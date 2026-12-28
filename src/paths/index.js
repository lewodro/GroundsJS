// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Roads, plazas and garden paths: closed geometry with a plan of measured parts, walkable surfaces and sockets.
import { Box3 } from 'three'
import { buildDrain } from './drain.js'
import { build as buildLoose } from './edging.js'
import { buildDriveway } from './driveway.js'
import { buildFlags } from './flags.js'
import { buildJunction } from './junction.js'
import { buildPlaza } from './plaza.js'
import { buildRoad } from './road.js'
import { buildRoundabout } from './roundabout.js'
import { buildStonePath } from './stone-path.js'
import { readSite } from './survey.js'

const builders = new Map([['road', buildRoad], ['roadJunction', buildJunction], ['roundabout', buildRoundabout], ['driveway', buildDriveway], ['drain', buildDrain],
  ['plaza', buildPlaza], ['paving', buildFlags], ['stonePath', buildStonePath], ['stepping', buildLoose], ['edging', buildLoose]])
export const pathKinds = Object.freeze([...builders.keys()])
export { createDrainCut, drainAlongRoad } from './drain.js'
export { roadOnBridge } from './road.js'
export { layRoad } from './lay.js'

const numbers = new Set(['width', 'height', 'depth', 'spacing', 'gap', 'rows', 'rise', 'startY', 'endY', 'blockLength', 'slabLength', 'stoneSize', 'sizeVariation', 'scatter', 'seed'])
function readPoints(points) {
  if (!Array.isArray(points) || points.length < 2 || points.length > 3000) throw new RangeError('Supply 2 to 3000 path points.')
  const line = []
  let length = 0
  for (const p of points) {
    const { x, z } = Array.isArray(p) ? { x: p[0], z: p[1] } : p ?? {}
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.max(Math.abs(x), Math.abs(z)) > 1e5) throw new TypeError('Use finite local x and z coordinates within 100 km of the origin.')
    const step = line.length ? Math.hypot(x - line.at(-1).x, z - line.at(-1).z) : 1
    if (step < 1e-5) continue
    if (line.length) length += step
    line.push({ x, z })
  }
  if (length < 0.5 - 1e-8 || length > 100.000001) throw new RangeError('Draw a path between 0.5 and 100 m long.')
  return { line, length }
}
function readOptions(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw new TypeError('Expected an options object.')
  if (options.detail !== undefined && !['full', 'low'].includes(options.detail)) throw new TypeError('Expected full or low detail.')
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined) continue
    if (typeof value === 'number' ? !Number.isFinite(value) : numbers.has(key)) throw new TypeError('Expected a number for ' + key + '.')
  }
  if (options.seed !== undefined && (!Number.isInteger(options.seed) || options.seed < 0 || options.seed > 0xffffffff)) throw new RangeError('Use an unsigned 32-bit seed.')
  return { ...options }
}

/**
 * Builds one kind along `points`, each `[x, z]` or `{ x, z }` in local metres, Y up. `terrain` is `heightAt(x, z)` or an
 * object with `heightAt`. Returns `{ group, plan, stats, bounds, dispose }` and owns no scene or render loop.
 */
export function buildPath(kind, points, options = {}, terrain) {
  const build = builders.get(kind)
  if (!build) throw new RangeError('Unknown path kind. See pathKinds for the list.')
  const { line, length } = readPoints(points), site = readSite(terrain), flat = terrain === undefined
  const { group, plan: raw } = build(kind, line, readOptions(options), flat ? undefined : site.ground, typeof terrain === 'object' ? site : undefined)
  const plan = { ...raw, kind, parts: raw.parts.map((p, i) => p.id && p.material ? p : { ...p, id: p.id ?? p.name ?? p.role + '-' + i, material: p.material ?? 'stone' }) }
  const geometries = new Set(), materials = new Set(), stats = { triangles: 0, vertices: 0, batches: 0, members: plan.parts.length, pathLength: length }
  group.traverse(m => {
    if (!m.isMesh) return
    geometries.add(m.geometry); [m.material].flat().forEach(x => materials.add(x))
    stats.triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3
    stats.vertices += m.geometry.attributes.position.count; stats.batches++
  })
  let live = true
  const dispose = () => { if (!live) return; live = false; group.removeFromParent(); for (const x of [...geometries, ...materials]) x.dispose() }
  const bounds = new Box3().setFromObject(group)
  if (!stats.triangles || ![...bounds.min, ...bounds.max].every(Number.isFinite)) { dispose(); throw new RangeError('The path produced no usable geometry. Check its length and dimensions.') }
  group.userData.staticSubtree = group.userData.staticShadow = true
  return { group, plan, stats, bounds, dispose }
}
