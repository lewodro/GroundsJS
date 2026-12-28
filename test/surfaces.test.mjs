import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { corridor, createGrounds, createSurfaceMaterial, createSurfaces, getSurface, maskOf, polygon, registerSurface, splash, surfaceNames } from '../src/index.js'

const TREADMARKS = ['stone', 'asphalt', 'earth', 'grass', 'leaves', 'mud', 'snow']
test('every surface follows the common description', () => {
  assert.deepEqual(surfaceNames(), ['gravel', 'cartTrack', 'lawn', 'bed', 'slabs', 'cobbles', 'planks', 'floorboards', 'parquet', 'treadPlate', 'asphalt', 'rammedEarth', 'sand', 'tilth', 'snow', 'wildCobbles', 'aggregate', 'oldConcrete', 'roadSlabs', 'pavers', 'clinker', 'polygonSlabs', 'terrazzo', 'largeTerrazzo', 'roadAsphalt', 'ballast', 'pebbles', 'desert', 'volcanic', 'forestFloor', 'forestTrack', 'ploughed', 'sown', 'crackedClay', 'slush', 'ruttedIce',
    'curledMud', 'washedSilt', 'ironMud', 'churnedLoam', 'duneTrail', 'slateScree', 'windCrust', 'honeycombRock', 'rainPits', 'lavaRafts', 'ashStripes', 'saltPan', 'wadiGravel', 'clayRills', 'hotEarth', 'dryingPool', 'puddleIce', 'zebraCrossing', 'tramJunction', 'brokenAsphalt', 'encaustic', 'romanMosaic'])
  for (const name of surfaceNames()) {
    const s = getSurface(name); assert.equal(s.name, name); assert(s.title && s.family && s.step.kind); assert(TREADMARKS.includes(s.step.material), name)
    for (let i = 0; i < 4000; i++) { const x = (i % 97 - 48) * 0.031, z = (i % 61 - 30) * 0.043, d = s.depth(x, z); assert(d <= 1e-12 && d >= -(s.relief ?? 0) - 1e-9, `${name} ${d}`); assert.equal(d, s.depth(x, z)); if (s.swell) assert(Math.abs(s.swell(x, z)) < 0.05) }
  }
})
test('herringbone blocks tile the plane', () => {
  const { block } = getSurface('parquet'), cells = new Map()
  for (let i = -30; i < 30; i++) for (let j = -30; j < 30; j++) { const b = block((i + 0.5) * 0.09, (j + 0.5) * 0.09), k = `${b.along},${b.i},${b.j}`; cells.set(k, (cells.get(k) ?? 0) + 1); assert(b.along ? b.j === j && i >= b.i && i < b.i + 6 : b.i === i && j >= b.j && j < b.j + 6) }
  assert(Math.max(...cells.values()) === 6)
})
test('the registry rejects incomplete and repeated entries', () => {
  assert.throws(() => getSurface('lava')); assert.throws(() => registerSurface({ name: 'sand' })); assert.throws(() => registerSurface(getSurface('sand')))
  assert.throws(() => registerSurface({ name: 'cork', step: { kind: 'wood', material: 'stone', hard: true }, depth: () => 0, glsl: '' }))
})
test('blended ground reports height, step and wetness', () => {
  const sandy = maskOf(polygon([[0, -5], [5, -5], [5, 5], [0, 5]]), 0.4), g = createSurfaces({ layers: ['cobbles', { surface: 'sand', mask: sandy, angle: 0.5 }], size: [8, 8], cell: 0.2, damp: x => x < 0 ? 0.5 : 0 })
  assert.equal(g.surfaceAt(-2, 0).kind, 'stone'); assert.equal(g.surfaceAt(2, 0).kind, 'sand'); assert(g.surfaceAt(-2, 0).wet > 0.4); assert.equal(g.surfaceAt(9, 0), null); assert.equal(g.at(9, 0), null)
  assert.equal(g.at(-2, 0), 0); assert.notEqual(g.at(2, 0), 0)
  const p = g.mesh.geometry.attributes.position; for (let i = 0; i < p.count; i += 11) { const y = g.at(p.getX(i), p.getZ(i)); if (y !== null) assert(Math.abs(p.getY(i) - y) < 1e-6) }
  g.setWetness(1); assert(g.surfaceAt(2, 0).wet > 0.6); g.setWear(0.9); g.setQuality('low'); assert.equal(g.quality, 'low'); g.dispose()
})
test('surfaces sit on a wheel profile', () => {
  const grounds = createGrounds({ paths: [{ points: [[0, -4], [0, 4]] }] }), g = createSurfaces({ layers: ['rammedEarth'], grounds, size: [6, 6], cell: 0.2 })
  assert(Math.abs(g.at(0.7, 0) - grounds.at(0.7, 0)) < 0.02); g.dispose()
})
test('invalid layers are refused', () => {
  assert.throws(() => createSurfaces({ layers: [] })); assert.throws(() => createSurfaces({ layers: ['slabs', 'sand'] })); assert.throws(() => createSurfaces({ layers: ['gravel'] }), /loadTextures/)
  assert.throws(() => createSurfaceMaterial({ layers: ['slabs'], wear: () => 1 }), /size/); assert.throws(() => createSurfaces({ layers: [{ surface: 'bed', angle: 1 }] }))
  const m = createSurfaceMaterial({ layers: [{ surface: 'planks', angle: 1.5708 }] }); m.setQuality('medium'); assert.equal(m.quality, 'medium'); m.dispose()
})
test('splash drifts with the wind and ends within its reach', () => {
  const still = splash([[0, 0, 1]]), windy = splash([[0, 0, 1]], { wind: [1, 0] }), sum = (f, side) => { let s = 0; for (let i = 0; i < 40; i++) for (let j = -20; j < 20; j++) { const v = f(side * i * 0.1, j * 0.1); assert(v >= 0 && v <= 1); s += v } return s }
  assert(sum(windy, 1) > 1.6 * sum(windy, -1)); assert(still(0, 0) > 0.4); assert.equal(still(3, 0), 0); assert.throws(() => splash([])); assert.throws(() => splash([[0, 0, -1]]))
})
test('dust needs an extent once it varies', () => {
  assert.throws(() => createSurfaceMaterial({ layers: ['floorboards'], dust: () => 1 }), /size/)
  const m = createSurfaceMaterial({ layers: ['floorboards'], dust: x => x < 0 ? 1 : 0, wear: maskOf(corridor([[0, -2], [0, 2]], 1), 0.8), size: [4, 4] })
  assert.equal(m.mask.get(-1, 0, 3), 1); assert.equal(m.mask.get(1, 0, 3), 0); assert.equal(m.info.get(0, 0, 3), 1); m.dispose()
})
test('contacts and cover can follow later', () => {
  const g = createSurfaces({ layers: ['slabs'], size: [4, 4], cell: 0.5 })
  assert.throws(() => createSurfaceMaterial({ layers: ['slabs'] }).setContacts([]), /size/); assert.throws(() => g.setContacts([1])); assert.throws(() => g.setCover({ colour: () => {}, near: 3, far: 2 }))
  g.setCover({ near: 4, far: 9, colour(x, z, out) { out[1] = 0.5; out[3] = x > 0 ? 1 : 0 } }); assert.equal(g.uniforms.gCoverRange.value.y, 9); assert.equal(g.uniforms.gCover.value.image.data[3], 0); g.setCover(null); assert.equal(g.uniforms.gCover.value, null)
  const m = createSurfaceMaterial({ layers: ['slabs'], size: [4, 4] }); m.setContacts([(x, z) => Math.hypot(x, z) - 0.5, { shape: x => 2 - x, reach: 0.4 }, { shade: (x, z) => z < -1.5 ? 0.7 : 0 }])
  assert.equal(m.info.get(0, 0, 2), 1); assert(m.info.get(1, 0.5, 2) < 0.01); assert(m.info.get(1.95, 1, 2) > 0.9); assert(Math.abs(m.info.get(1, -1.8, 2) - 0.7) < 1e-6); m.dispose(); g.dispose()
})
test('wheel tracks follow the line of the way', () => {
  const tracks = [{ points: [[0, 5], [0, -5]], width: 3, gauge: 1.4, strength: 0.8 }], m = createSurfaceMaterial({ layers: ['rammedEarth'], tracks, size: [10, 14] })
  const at = (x, z) => [0, 1, 2, 3].map(c => m.track.get(x, z, c)), right = at(0.7, 1), left = at(-0.7, 1)
  assert(Math.abs(right[0] - 0.7) < 0.06 && Math.abs(left[0] + 0.7) < 0.06); assert(Math.abs(right[1] - 4) < 0.06); assert(right[2] > 0.75 && right[2] <= 0.8001); assert(Math.abs(right[3] - 0.7) < 1e-6); assert.equal(at(4, 0)[2], 0)
  const plain = createSurfaceMaterial({ layers: ['rammedEarth'], size: [10, 14] }); assert.equal(plain.track, null); assert.notEqual(m.material.customProgramCacheKey(), plain.material.customProgramCacheKey()); m.dispose(); plain.dispose()
  assert.throws(() => createSurfaceMaterial({ layers: ['rammedEarth'], tracks }), /size/)
  for (const bad of [[], [{ points: [[0, 0]] }], [{ points: [[0, 0], [0, 0]] }], [{ points: [[0, 0], [1, 0]], gauge: 5 }], [{ points: [[0, 0], [1, 0]], strength: 2 }]]) assert.throws(() => createSurfaceMaterial({ layers: ['sand'], tracks: bad, size: [4, 4] }))
})
test('a layer can carry its own tint', () => {
  const m = createSurfaceMaterial({ layers: [{ surface: 'rammedEarth', tint: [1.5, 1.4, 1.2] }] }); assert.deepEqual(m.layers[0].tint, [1.5, 1.4, 1.2]); m.dispose()
  assert.throws(() => createSurfaceMaterial({ layers: [{ surface: 'sand', tint: [1, -1, 1] }] }), /tint/)
})
test('dug soil carries clods only where it lies', () => {
  const dug = (x, z) => x > 0 ? 1 : 0, g = createSurfaces({ layers: ['rammedEarth', { surface: 'tilth', mask: dug }], size: [4, 4], cell: 0.1 }), clods = g.group.getObjectByName('grounds-clods')
  const m = new Matrix4(), at = new Vector3(); let n = 0
  for (const mesh of clods.children) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); at.setFromMatrixPosition(m); assert(at.x > 0 && at.x < 2 && Math.abs(at.y - g.at(at.x, at.z)) < 0.02); n++ }
  assert(n > 1000 && n < 1700, `${n}`); assert.equal(g.surfaceAt(1, 0).kind, 'soil'); g.setQuality('low'); assert.equal(clods.visible, false); g.dispose()
})
