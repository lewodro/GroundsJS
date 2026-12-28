// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Modified to check batch completeness and heavy-scene scaling before publishing timings.
// Selection and acceptance rules shared by capture and offline tests.
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { cases, controls } from '../examples/compare-nodes/cases.js'
import { hasHeightProbe, heightTolerance } from '../examples/compare-nodes/heights.js'
import { benchmarkCases, summarize } from '../examples/compare-nodes/benchmark.js'

export function selectCases(filter, timing = false) {
  if (filter === undefined && !timing) return cases
  const catalogue = timing ? [...cases, ...controls] : cases
  const keys = filter === undefined ? benchmarkCases : filter.split(',').map(key => key.trim())
  const selected = new Set(timing ? [controls[0]] : [])
  for (const key of keys) {
    let matches = catalogue.filter(c => c.id === key || c.group === key)
    if (!matches.length) {
      matches = catalogue.filter(c => c.name === key)
      if (matches.length > 1) throw new Error('Ambiguous name, use a case ID for ' + key)
    }
    if (!matches.length) throw new Error('Unknown group or case ' + JSON.stringify(key))
    for (const entry of matches) selected.add(entry)
  }
  if (timing) selected.add(controls[1])
  return [...selected]
}

export function limits(override) {
  const maxMAE = override === undefined ? 1 : Number(override)
  if (!Number.isFinite(maxMAE) || maxMAE < 0 || maxMAE > 255 || String(override).trim() === '')
    throw new Error('Expected --max-mae between 0 and 255')
  // D3D11 can lose the square of a selected grain tint. These two limits
  // are explicit in the report. A CLI limit always replaces the entire set.
  return {
    maxMAE, webgpuMAE: override === undefined ? { 'surface-ashStripes': 2.75, 'surface-volcanic': 2.25 } : {},
    maxHeightMetres: heightTolerance, maxContactMAE: 1 / 255,
  }
}

export function imageFiles(backend, id) {
  return ['classic', 'nodes'].map(side => backend + '/' + id + '-' + side + '.png')
}

export function violations(row, tolerance) {
  const { id, backend, heights } = row
  const errors = []
  function check(name, value, max) {
    if (!Number.isFinite(value) || value < 0) errors.push('Missing or invalid ' + name)
    else if (value > max) errors.push(name + ' ' + value + ' exceeds ' + max)
  }
  const maxMAE = backend === 'webgpu' ? tolerance.webgpuMAE[id] ?? tolerance.maxMAE : tolerance.maxMAE
  check('RGB MAE', row.mae, maxMAE)
  if (id === 'terrain-contacts') check('contact MAE', row.contacts?.mae, tolerance.maxContactMAE)
  const flow = id.startsWith('flow-')
  if (flow || (id.startsWith('surface-') && hasHeightProbe(id.slice(8)))) {
    const keys = flow ? ['nodesVsClassic', 'solverNodesVsClassic'] : ['nodesVsClassic', 'classicVsCPU', 'nodesVsCPU']
    for (const key of keys) check(key + ' max metres', heights?.[key]?.maxMetres, tolerance.maxHeightMetres)
  }
  return errors
}

function completeTrial(sample, settings, heavy) {
  const complete = batches => Array.isArray(batches) && batches.length === settings.batches &&
    batches.every(b => Number.isSafeInteger(b.frames) && b.frames >= settings.frames &&
      Number.isFinite(b.elapsedMs) && b.elapsedMs >= settings.batchMs &&
      Number.isFinite(b.cpuSubmissionMs) && b.cpuSubmissionMs >= 0 && b.cpuSubmissionMs <= b.elapsedMs &&
      (b.gpuMs === null || (Number.isFinite(b.gpuMs) && b.gpuMs > 0)))
  return sample?.memory?.afterDispose && complete(sample.batches) && (!heavy || complete(sample.doublePixels)) &&
    [sample.setupMs, sample.compileMs, sample.firstDrawMs].every(ms => Number.isFinite(ms) && ms >= 0)
}

// Each node backend has its own classic control. A failed control
// invalidates both sides of that comparison, including filtered runs.
export function plausibility(rows, settings) {
  const invalid = reason => ({ valid: false, reason })
  const larger = settings.doublePixels
  if (larger?.width * larger?.height !== 2 * settings.width * settings.height)
    return invalid('Expected exactly twice the pixel count')
  if (!rows.some(row => row.id === 'benchmark-empty')) return invalid('Missing empty baseline')
  const heavy = rows.find(row => row.id === 'benchmark-heavy')
  if (!heavy) return invalid('Missing heavy scene')
  for (const row of rows) {
    if (row.trials?.length !== settings.rounds || row.trials.some(t =>
      ['classic', 'nodes'].some(side => !completeTrial(t[side], settings, row === heavy))))
      return invalid('Incomplete benchmark for ' + row.id)
  }
  const summary = summarize(heavy.trials)
  const scale = {}
  for (const side of ['classic', 'nodes']) {
    const single = summary[side].throughputMsPerFrame.median
    const doubled = summary[side].doublePixels.throughputMsPerFrame.median
    if (!(single > 0 && doubled > single))
      return invalid('Heavy-scene median did not increase at twice the pixels for ' + side)
    scale[side] = doubled / single
  }
  return { valid: true, scale }
}

// Audit identities, not just totals. A duplicate must never hide a missing
// pair. Validate the files on disk even if the page reported success.
export async function audit(report, folder) {
  const missing = new Set(report.backends.flatMap(b => report.cases.map(id => b + '/' + id)))
  const problems = []
  for (const row of report.results) {
    const { backend, id } = row
    if (!missing.delete(backend + '/' + id)) {
      problems.push({ backend, id, reason: 'Unexpected or duplicate result' })
      continue
    }
    if (report.mode === 'performance') continue
    const errors = violations(row, report.tolerance)
    for (const [index, path] of imageFiles(backend, id).entries()) {
      const file = await stat(join(folder, path)).catch(() => null)
      if (row.files?.[index] !== path || !file?.isFile() || !file.size) errors.push('Missing image ' + path)
    }
    if (errors.length) problems.push({ backend, id, reason: errors.join(', ') })
  }
  for (const key of missing) {
    const [backend, id] = key.split('/')
    problems.push({ backend, id, reason: 'Missing result' })
  }
  const checks = {}
  if (report.mode === 'performance') {
    checks.plausibility = {}
    for (const backend of report.backends) {
      const rows = report.results.filter(row => row.backend === backend)
      const verdict = plausibility(rows, report.settings)
      checks.plausibility[backend] = verdict
      if (!verdict.valid) problems.push({ backend, id: 'performance', reason: 'INVALID. ' + verdict.reason })
    }
  }
  return { ...checks, expected: report.cases.length * report.backends.length, problems,
    passed: !problems.length && !report.failures.length && report.results.length > 0 }
}
