// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Modified to gate performance summaries on calibrated, completed batches and pixel scaling.
// Run on a machine with a real, hardware-accelerated browser.
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { settings } from '../examples/compare-nodes/cases.js'
import { benchmarkDefaults, doublePixels, summarize } from '../examples/compare-nodes/benchmark.js'
import { audit, imageFiles, limits, selectCases } from './nodes-report.mjs'
import { demoServer } from './serve.mjs'

const { values } = parseArgs({ options: {
  backend: { type: 'string', default: 'both' },
  filter: { type: 'string' },
  only: { type: 'string' },
  'max-mae': { type: 'string' },
  performance: { type: 'boolean', default: false },
  frames: { type: 'string' },
  batches: { type: 'string' },
  'batch-ms': { type: 'string' },
  rounds: { type: 'string' },
  warmup: { type: 'string' },
  view: { type: 'string', default: settings.view },
  quality: { type: 'string', default: settings.quality },
  shadows: { type: 'boolean', default: settings.shadows },
  channel: { type: 'string' },
} })
for (const [option, choices] of Object.entries({
  backend: ['webgpu', 'webgl', 'both'], view: ['detail', 'plan'], quality: ['high', 'medium', 'low'],
})) {
  if (!choices.includes(values[option])) throw new Error('Expected --' + option + ' ' + choices.join(' | '))
}
const backends = values.backend === 'both' ? ['webgpu', 'webgl'] : [values.backend]
const { view, quality, shadows, performance: timing } = values
if (values.only !== undefined && values.filter !== undefined) throw new Error('Use either --filter or --only')
const selected = selectCases(values.filter ?? values.only, timing)
const benchmark = { ...benchmarkDefaults }
if (timing && values['max-mae'] !== undefined) throw new Error('--max-mae is for compare:nodes')
for (const key of ['frames', 'warmup', 'rounds', 'batches', 'batch-ms']) {
  if (values[key] === undefined) continue
  if (!timing) throw new Error('--' + key + ' is for perf:nodes')
  const n = Number(values[key])
  if (!Number.isSafeInteger(n) || !values[key].trim() || n < (key === 'warmup' ? 0 : 1))
    throw new Error('Invalid --' + key)
  if (key === 'batches' && n % 2) throw new Error('Use an even --batches count to balance the order')
  if (key === 'batch-ms' && n < 100) throw new Error('Use --batch-ms of at least 100')
  if ((key === 'frames' || key === 'warmup') && n > 131072) throw new Error('Too many frames per batch')
  benchmark[key === 'batch-ms' ? 'batchMs' : key] = n
}
const report = {
  started: new Date().toISOString(), mode: timing ? 'performance' : 'comparison',
  settings: { ...settings, view, quality, shadows, ...(timing ? {
    ...benchmark, doublePixels, heavy: { quality: 'high', shadows: true, shadowMapSize: 1024 },
    completion: { webgl: 'readPixels 1x1', webgpu: 'queue.onSubmittedWorkDone' },
  } : {}) },
  tolerance: timing ? undefined : limits(values['max-mae']),
  backends, cases: selected.map(entry => entry.id), hardware: {}, results: [], failures: [],
}
const folder = join('output', timing ? 'nodes-perf' : 'nodes', report.started.replace(/[:.]/g, '-'))
const save = () => writeFile(join(folder, 'report.json'), JSON.stringify(report, null, 2) + '\n')

async function openBrowser() {
  const options = { headless: false }
  if (values.channel) return chromium.launch({ ...options, channel: values.channel })
  try { return await chromium.launch({ ...options, channel: 'chrome' }) }
  catch (error) {
    if (!/not found|doesn't exist|not installed/i.test(error.message)) throw error
    return chromium.launch(options)
  }
}

async function newPage(browser, url, backend) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  try {
    await page.goto(url, { waitUntil: 'load' })
    if (errors.length) throw new Error(errors.join('\n'))
    const hardware = await page.evaluate(() => window.groundsComparison.init())
    if (hardware.backend !== backend) throw new Error('Unexpected renderer fallback')
    if (/swiftshader|llvmpipe|software rasterizer|microsoft basic render driver|\bwarp\b/i.test(hardware.classic + ' ' + hardware.nodes))
      throw new Error('Software renderer detected. ' + JSON.stringify(hardware))
    if (errors.length) throw new Error(errors.join('\n'))
    if (!report.hardware[backend]) console.log(hardware)
    report.hardware[backend] = hardware
    return { page, errors }
  } catch (error) { await page.close(); throw error }
}

async function measure(page, id, nodesFirst) {
  let timer
  try {
    return await Promise.race([
      timing
        ? page.evaluate(args => window.groundsComparison.benchmark(args), { id, ...benchmark, nodesFirst })
        : page.evaluate(name => window.groundsComparison.measure(name), id),
      new Promise((_, reject) => {
        const timeout = timing ? 180000 + 12 * benchmark.batches * benchmark.batchMs : 180000
        timer = setTimeout(() => reject(new Error('Measurement timed out after ' + timeout / 1000 + ' s')), timeout)
      }),
    ])
  } finally { clearTimeout(timer) }
}

async function capture(browser, origin, backend) {
  const params = new URLSearchParams({ capture: '1', backend, quality, view, shadows: shadows ? '1' : '0' })
  const url = origin + '/examples/compare-nodes/?' + params
  await mkdir(join(folder, backend), { recursive: true })
  let session
  try {
    for (const [index, { id }] of selected.entries()) {
      // Bound the lifetime of driver pipeline caches on a long catalogue run.
      if (session && index % 16 === 0) { await session.page.close(); session = null }
      session ??= await newPage(browser, url, backend)
      try {
        const data = await measure(session.page, id)
        if (data.id !== id || data.hardware.backend !== backend) throw new Error('Mismatched capture')
        const { images, metrics, heights, warnings } = data
        if (session.errors.length) throw new Error(session.errors.join('\n'))
        const files = imageFiles(backend, id)
        for (const [i, file] of files.entries()) {
          if (!images[i].startsWith('data:image/png;base64,')) throw new Error('PNG encoding failed')
          const bytes = Buffer.from(images[i].split(',')[1], 'base64')
          if (bytes.length < 33 || bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
            bytes.readUInt32BE(16) !== settings.width || bytes.readUInt32BE(20) !== settings.height)
            throw new Error('Invalid PNG ' + file)
          await writeFile(join(folder, file), bytes)
        }
        report.results.push({ backend, id, files, ...metrics, heights, warnings })
        console.log(backend, (index + 1) + '/' + selected.length, id, 'MAE', metrics.mae.toFixed(3), 'RMSE', metrics.rmse.toFixed(3))
      } catch (error) {
        const reason = [...new Set([error.message, ...session.errors])].join('\n')
        report.failures.push({ backend, id, reason })
        console.error(backend, id, reason)
        await session.page.close().catch(() => {})
        session = null
      }
      await save()
    }
  } finally { await session?.page.close() }
}

async function profile(browser, origin, backend) {
  const params = new URLSearchParams({ capture: '1', performance: '1', backend, quality, view, shadows: shadows ? '1' : '0' })
  const url = origin + '/examples/compare-nodes/?' + params
  for (const [index, { id }] of selected.entries()) {
    const trials = []
    try {
      for (let round = 0; round < benchmark.rounds; round++) {
        const { page, errors } = await newPage(browser, url, backend)
        try {
          const trial = await measure(page, id, (index + round) % 2 === 1)
          if (errors.length) throw new Error(errors.join('\n'))
          trials.push(trial)
        } finally { await page.close() }
      }
      report.results.push({ backend, id, trials })
      console.log(backend, (index + 1) + '/' + selected.length, id, 'collected')
    } catch (error) {
      report.failures.push({ backend, id, reason: error.message, trials })
      console.error(backend, id, error.message)
    }
    await save()
  }
}

function printTimings() {
  const pair = metric => metric ? metric.median.toFixed(3) + '/' + metric.p95.toFixed(3) : 'unavailable'
  for (const row of report.results) {
    const { backend, id, trials } = row
    row.valid = report.audit.plausibility[backend].valid
    row.summary = row.valid ? summarize(trials) : null
    if (!row.valid) continue
    for (const [side, data] of Object.entries(row.summary)) {
      console.log(backend, id, side, 'median/p95 ms per frame',
        'throughput', pair(data.throughputMsPerFrame), 'CPU submission', pair(data.cpuSubmissionMsPerFrame),
        'GPU timer', pair(data.gpuMsPerFrame),
        ...(data.doublePixels ? ['2x pixels throughput', pair(data.doublePixels.throughputMsPerFrame)] : []),
        'compile ms', pair(data.compileMs),
        ...(data.nodeBuildMs ? ['node build ms', pair(data.nodeBuildMs), 'pipeline pending ms', pair(data.pipelinePendingMs)] : []),
        'retained geometries/textures per trial',
        trials.map(t => [t[side].memory.retained.geometries, t[side].memory.retained.textures]))
    }
  }
}

const server = demoServer()
let browser
try {
  await mkdir(folder, { recursive: true })
  console.log(timing ? 'Saving performance report.json in' : 'Saving images and report.json in', folder)
  if (!timing) console.log('Tolerances', report.tolerance)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  browser = await openBrowser()
  report.browser = browser.version()
  for (const backend of backends) {
    try { await (timing ? profile : capture)(browser, 'http://127.0.0.1:' + server.address().port, backend) }
    catch (error) {
      report.failures.push({ backend, reason: error.message })
      console.error(backend, error.message)
    }
  }
  report.finished = new Date().toISOString()
  report.audit = await audit(report, folder)
  if (timing) printTimings()
  await save()
  for (const { backend, id, reason } of report.audit.problems) console.error(backend, id, reason)
  console.log(report.results.length + '/' + report.audit.expected + ' pairs in ' + folder)
  if (!report.audit.passed) process.exitCode = 1
} finally {
  server.close()
  await browser?.close()
}
