import test from 'node:test'
import assert from 'node:assert/strict'
import { corridor, createGrounds, ellipse, polygon } from '../src/index.js'
import { ragged } from '../src/ground.js'
import { buildMesh, LAWN_HEIGHT } from '../src/mesh.js'
import { hash4, stone } from '../src/hash.js'
import { SITES } from '../examples/sites.js'

const base = { size: [6, 6], centre: [0, 0], cell: 0.1, bedHeight: 0.12, holeDepth: 0.5 }
function areas(g) {
  const p = g.attributes.position, s = g.attributes.groundState, ix = g.index, sum = [0, 0, 0, 0]
  for (let i = 0; i < ix.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => ix.getX(i + k)), kind = s.getX(a)
    const area = ((p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a))) / 2
    if (kind !== 2) assert(area > -1e-9, 'surface triangles face up')
    sum[kind] += area
  }
  return sum
}

test('shapes return signed distances', () => {
  const square = polygon([[-1, -1], [1, -1], [1, 1], [-1, 1]])
  assert.equal(square(0, 0), -1); assert.equal(square(3, 0), 2)
  assert(Math.abs(corridor([[0, 0], [0, 4]], 2)(3, 2) - 2) < 1e-12)
  assert(Math.abs(ellipse(0, 0, 2, 1)(2, 0)) < 1e-12)
  assert.throws(() => polygon([[0, 0], [1, 1]]))
})
test('lawn, bed and hole cut the surface without gaps', () => {
  const lawn = ellipse(-1, 0, 1.6, 2), bed = ellipse(-1, 0, 0.8, 1), hole = polygon([[1.23, -0.61], [2.31, -0.61], [2.31, 0.72], [1.23, 0.72]])
  const [path, turf, , soil] = areas(buildMesh({ ...base, grounds: createGrounds(), lawn, bed, hole }))
  assert(Math.abs(path + turf + soil - (36 - 1.08 * 1.33)) < 0.02)
  assert(Math.abs(turf + soil - Math.PI * 3.2) < 0.05); assert(Math.abs(soil - Math.PI * 0.8) < 0.03)
})
test('path vertices follow the height function', () => {
  const grounds = createGrounds({ paths: [{ points: [[0, -4], [0, 4]], width: 3 }] }), g = buildMesh({ ...base, grounds, lawn: polygon([[2, -3], [3, -3], [3, 3], [2, 3]]) }), p = g.attributes.position, s = g.attributes.groundState
  for (let i = 0; i < p.count; i += 7) { const y = grounds.at(p.getX(i), p.getZ(i)); if (s.getX(i) === 0) assert(Math.abs(p.getY(i) - y) < 1e-6); if (s.getX(i) === 1) assert(Math.abs(p.getY(i) - y - LAWN_HEIGHT) < 1e-6) }
})
test('walls close lawn edges and face the path', () => {
  const g = buildMesh({ ...base, grounds: createGrounds(), lawn: ellipse(0, 0, 1.5, 1.5) }), p = g.attributes.position, s = g.attributes.groundState, n = g.attributes.normal, ix = g.index; let length = 0
  for (let i = 0; i < ix.count; i += 3) { const [a, b, c] = [0, 1, 2].map(k => ix.getX(i + k)); if (s.getX(a) !== 2) continue
    const u = [p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)], v = [p.getX(c) - p.getX(a), p.getY(c) - p.getY(a), p.getZ(c) - p.getZ(a)]
    const f = [u[1] * v[2] - u[2] * v[1], 0, u[0] * v[1] - u[1] * v[0]]; assert(f[0] * n.getX(a) + f[2] * n.getZ(a) >= -1e-12, 'winding matches normal'); assert(n.getX(a) * p.getX(a) + n.getZ(a) * p.getZ(a) > 0, 'normal points to the path'); length += Math.hypot(f[0], f[2]) / 2 / LAWN_HEIGHT }
  assert(Math.abs(length - Math.PI * 3) < 0.05)
})
test('scatter is deterministic and bounded', () => {
  for (let i = -300; i < 300; i++) { const h = hash4(i, i * 7, 1); assert.deepEqual(h, hash4(i, i * 7, 1)); for (const v of h) assert(v >= 0 && v < 1); const s = stone(i, 3, 1); assert(s[2] >= 0 && s[2] < 0.0137) }
})
test('every lab site builds', () => { for (const site of Object.values(SITES)) { const { size, grounds = createGrounds(), lawn, bed, hole } = site(); const g = buildMesh({ ...base, size, cell: 0.2, grounds, lawn, bed, hole }); assert(g.index.count > 1000); assert(g.attributes.position.array.every(Number.isFinite)) } })
test('a ragged lawn edge stays within its limit and closes', () => {
  const round = ellipse(0, 0, 1.5, 1.5), rough = ragged(round, 0.05); let moved = 0
  for (let i = 0; i < 720; i++) { const a = i / 720 * Math.PI * 2, d = rough(Math.cos(a) * 1.5, Math.sin(a) * 1.5); assert(Math.abs(d) <= 0.05); moved = Math.max(moved, Math.abs(d)) }
  assert(moved > 0.02); assert.equal(rough(0, 0), round(0, 0)); assert.equal(ragged(round, 0), round)
  const [path, turf] = areas(buildMesh({ ...base, grounds: createGrounds(), lawn: rough })); assert(Math.abs(path + turf - 36) < 1e-6)
})
test('sod is marked at the top of a lawn edge only', () => {
  const g = buildMesh({ ...base, grounds: createGrounds(), lawn: ellipse(0, 0, 1.5, 1.5) }), p = g.attributes.position, s = g.attributes.groundState
  for (let i = 0; i < p.count; i++) if (s.getX(i) === 2) assert.equal(s.getZ(i), p.getY(i) > 0.02 ? 1 : 0)
})
