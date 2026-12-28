// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { Color } from 'three'
import { createPaving } from '../paving.js'
import { crossing, spatialIndex } from './survey.js'

/**
 * Lays real stones over the carriageway of a road, junction or roundabout from `buildPath`. The smooth top drops by
 * `depth` and becomes the bed of the joints, the stones take its place at the planned height, so sockets, walking and
 * snapping stay valid. Options go to `createPaving`. Disposing the path afterwards does not dispose the stones.
 */
export function layRoad(path, { depth = 0.022, bed = 0x5d5344, roles = ['carriageway'], ...options } = {}) {
  const { plan, group } = path, tops = plan.surfaces.filter(s => roles.includes(s.role)), parts = plan.parts.filter(p => roles.includes(p.role))
  if (!tops.length || !parts.length) throw new RangeError('This path has no carriageway to pave.')
  const points = [], index = []
  for (const { points: ring } of tops) { const first = points.length / 3; ring.forEach(p => points.push(p.x, p.y, p.z)); for (let i = 2; i < ring.length; i++) index.push(first, first + i - 1, first + i) }
  const query = spatialIndex(new Float64Array(points), new Uint32Array(index))
  const at = (x, z) => { let y = null; query(x - 1e-7, z - 1e-7, x + 1e-7, z + 1e-7, (a, b, c) => { y ??= crossing(a, b, c, { x, z }, false, 1e-8) }); return y }
  // Outside the carriageway the nearest known height serves, for the ends of stones that reach the edge.
  let last = points[1]
  const height = (x, z) => at(x, z) ?? last, mask = (x, z) => { const y = at(x, z); if (y === null) return false; last = y; return true }
  const xs = points.filter((_, i) => i % 3 === 0), zs = points.filter((_, i) => i % 3 === 2), box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
  let line = plan.road?.sections.map(s => [s.center.x, s.center.z]), half = plan.road ? plan.road.width / 2 : 0
  if (!line) {
    const c = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], d = plan.connectors?.[0]?.direction ?? { x: 1, z: 0 }, l = Math.hypot(d.x, d.z); half = Math.hypot(box[2] - box[0], box[3] - box[1]) / 2
    line = [-half, half].map(t => [c[0] + d.x / l * t, c[1] + d.z / l * t])
  }
  const tint = new Color(bed), meshes = new Map(group.children.map(m => [m.name, m]))
  for (const part of parts) {
    const { geometry: g } = meshes.get(part.material) ?? group.children[0], p = g.attributes.position, n = g.attributes.normal, seen = new Set()
    for (let i = part.triangleStart * 3; i < (part.triangleStart + part.triangleCount) * 3; i++) {
      const v = g.index ? g.index.getX(i) : i
      if (seen.has(v) || n.getY(v) < 0.5) continue
      seen.add(v); p.setY(v, p.getY(v) - depth); g.attributes.color.setXYZ(v, tint.r, tint.g, tint.b)
    }
    p.needsUpdate = g.attributes.color.needsUpdate = true
  }
  const stones = createPaving({ bond: 'across', lift: 0, line, band: [-half, half], ...options, height, mask, cut: true })
  group.add(stones.group)
  return stones
}
