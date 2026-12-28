import test from 'node:test'
import assert from 'node:assert/strict'
import { campGround, createGrounds, createSurfaces } from '../src/index.js'

test('sole pages preserve rim, tread and depression independent of mesh spacing', () => {
  const grounds = createGrounds({
    walks: [
      {
        points: [
          [0, 0],
          [0.5, 0],
        ],
        spacing: 0,
        wander: 0,
      },
    ],
  })
  const build = (cell) => createSurfaces({ grounds, layers: ['rammedEarth'], size: [2, 2], cell, imprints: true })
  const a = build(0.1),
    b = build(0.03)
  const map = a.uniforms.gSoles.value
  assert.deepEqual(map.image.data, b.uniforms.gSoles.value.image.data)
  let bottom = 128,
    rim = 128
  for (let i = 2; i < map.image.data.length; i += 4)
    if (map.image.data[i + 1]) {
      bottom = Math.min(bottom, map.image.data[i])
      rim = Math.max(rim, map.image.data[i])
    }
  assert(bottom < 75 && rim > 140)
  let disposed = 0
  for (const t of [map, a.uniforms.gSolePages.value]) t.addEventListener('dispose', () => disposed++)
  a.dispose()
  b.dispose()
  assert.equal(disposed, 2)
})

test('basin edges fade to exposed banks and all water batches dispose', () => {
  const grounds = createGrounds({ uneven: 0, height: (x, z) => Math.min(0.2, 0.2 * (x * x + z * z)) })
  const a = createSurfaces({
    grounds,
    layers: ['rammedEarth'],
    size: [3, 3],
    cell: 0.04,
    imprints: { puddles: { fill: 0.48 } },
  })
  const water = a.group.getObjectByName('grounds-water')
  const depths = water.geometry.attributes.clearance.array
  assert(water.material.transparent && depths.some((x) => x > 0.04) && depths.some((x) => x < 0.0001))
  assert(a.grid.shore.some((x) => x > 0 && x < 1))
  let disposed = 0,
    expected = 0
  water.traverse((m) => {
    for (const r of [m.geometry, m.material]) {
      expected++
      r.addEventListener('dispose', () => disposed++)
    }
  })
  a.dispose()
  assert.equal(disposed, expected)
})

test('wheel coverage survives successive mip levels and curved joins', () => {
  const grounds = createGrounds({
    paths: [
      {
        points: [
          [-2, 0],
          [0, 0.1],
          [2, 0],
        ],
        rutWidth: 0.07,
        gauge: 1,
      },
    ],
  })
  const a = createSurfaces({ grounds, layers: ['rammedEarth'], size: [3, 3], cell: 0.09, imprints: true })
  const t = a.uniforms.gWheelBed.value
  assert(t.generateMipmaps)
  const { width: w, height: h, data } = t.image
  for (let x = 0; x < w; x++) {
    let coverage = 0
    for (let y = 0; y < h / 2; y++) coverage += data[4 * (y * w + x)] / 255
    assert(coverage > 3 && coverage < 20)
  }
  a.dispose()
})

test('camp wear follows supplied approaches and bounded debris disposes in one batch', () => {
  const options = campGround({
    seed: 802,
    burns: [
      { position: [0, 0], radius: 0.76 },
      { position: [-2, 1.3], radius: 0.52 },
    ],
    walks: [
      {
        points: [
          [-17, 0],
          [17, 0],
        ],
      },
    ],
  })
  assert(options.wear(11, 0) > 0.75)
  assert.equal(options.wear(11, 3), 0)
  const a = createSurfaces({ ...options, size: [38, 38], cell: 38 / 310 })
  const detail = a.group.getObjectByName('grounds-camp-debris')
  assert(detail?.isMesh && detail.castShadow)
  let calls = 0,
    triangles = 0,
    disposed = 0
  a.group.traverse((m) => {
    if (!m.isMesh) return
    const passes = m.castShadow ? 2 : 1
    calls += passes
    triangles += ((m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3) * passes
  })
  assert(calls < 40 && triangles < 500000)
  for (const r of [detail.geometry, detail.material]) r.addEventListener('dispose', () => disposed++)
  a.dispose()
  assert.equal(disposed, 2)
})

test('boots alternate outwards and the wall facing the sun slopes down into the sole', () => {
  const g = createGrounds({
    walks: [
      {
        points: [
          [0, 0],
          [6, 0],
        ],
        wander: 0,
      },
    ],
  })
  const [p, q] = g.soles
  assert.equal(p.length, 0.29)
  assert.equal(p.width, 0.1)
  assert.equal(p.side, -q.side)
  for (const [i, s] of g.soles.entries()) {
    const degrees = ((Math.atan2(s.v, s.u) * 180) / Math.PI) * s.side
    assert(degrees >= 5 && degrees <= 10)
    if (i) assert(s.x - g.soles[i - 1].x >= 0.65 && s.x - g.soles[i - 1].x <= 0.75)
  }
  function at(p, a, b) {
    return g.at(p.x + a * p.u - b * p.v, p.z + a * p.v + b * p.u)
  }
  assert(at(p, -0.104, 0) < at(p, -0.037, 0) - 0.007)
  assert(at(p, 0.053, 0) < at(p, -0.037, 0) - 0.007)
  assert(at(p, 0.053, -0.058) > at(p, 0.053, 0.058))
  assert(Math.abs(at(p, 0.053, -0.058) - at(q, 0.053, 0.058)) < 1e-6)
  assert(g.normal(p.x + 0.053 * p.u - 0.045 * p.v, p.z + 0.053 * p.v + 0.045 * p.u, 0.002)[2] < -0.3)
})

test('shallow ground and deep mud change imprint depth and wall width', () => {
  const field = (depth) =>
    createGrounds({
      walks: [
        {
          points: [
            [0, 0],
            [1, 0],
          ],
          wander: 0,
          depth,
          spacing: 0,
        },
      ],
    })
  const dry = field(0.01),
    mud = field(0.026)
  const p = mud.soles[0]
  const read = (g, b) => g.at(0.05 * p.u - b * p.v, 0.05 * p.v + b * p.u)
  assert(read(mud, 0) < read(dry, 0) - 0.014)
  assert(read(mud, 0.039) - read(mud, 0) > read(dry, 0.039) - read(dry, 0))
})

test('moisture changes the width and depth of optional tyre beds in the exported grid', () => {
  const path = {
    points: [
      [-2, 0],
      [2, 0],
    ],
    rutWidth: 0.1,
    gauge: 1,
  }
  const make = (soilMoisture) => createGrounds({ paths: [path], soilMoisture })
  const dry = make(() => 0),
    wet = make(() => 1),
    legacy = make()
  assert.equal(dry.at(0, 0.5), 0)
  assert(wet.at(0, 0.5) < -0.07)
  assert(wet.at(0, 0.56) < legacy.at(0, 0.56))
  const ground = make((x) => (x < 0 ? 0 : 1))
  const grid = ground.bake({ size: [3, 2], resolution: [151, 101] })
  for (const x of [-1, 1]) assert(Math.abs(grid.query(x, 0.5).y - ground.at(x, 0.5)) < 1e-6)
})

test('the wet fringe decays outside a level pool without extending its mesh', () => {
  const g = createGrounds({ height: (x, z) => Math.min(0.08, 0.1 * Math.hypot(x, z)) })
  const grid = g.bake({ size: [2, 2], resolution: [101, 101], puddles: { fill: 0.5, shoreline: 0.09 } })
  const mid = 50 * 101 + 50
  const bank = grid.shore[mid + 23]
  assert(bank > grid.shore[mid + 30] && grid.shore[mid + 30] > 0)
  assert.equal(grid.shore[mid + 36], 0)
  assert(Number.isNaN(grid.puddleLevel[mid + 23]))
  for (let i = 1, tri = grid.waterTriangles(); i < tri.length; i += 3) assert(Math.abs(tri[i] - 0.04) < 1e-6)
})

test('meadow detail is seeded, bounded and released with the ground', () => {
  const build = () =>
    createSurfaces({
      grounds: createGrounds({
        seed: 410,
        paths: [
          {
            points: [
              [-3, 0],
              [3, 0],
            ],
            gauge: 1,
            rutWidth: 0.1,
          },
        ],
      }),
      size: [4, 4],
      cell: 0.04,
      layers: ['rammedEarth'],
      imprints: { meadow: true },
    })
  const a = build(),
    b = build()
  const cover = a.group.getObjectByName('grounds-soil-cover')
  const pos = cover.geometry.attributes.position
  assert(pos.count > 0 && pos.count < 150000)
  assert.deepEqual(pos.array, b.group.getObjectByName('grounds-soil-cover').geometry.attributes.position.array)
  let released = 0
  for (const target of [cover.geometry, cover.material]) target.addEventListener('dispose', () => released++)
  a.dispose()
  b.dispose()
  assert.equal(released, 2)
})

test('paired tyres preserve the centre strip even in saturated soil', () => {
  const g = createGrounds({
    paths: [
      {
        points: [
          [-2, 0],
          [2, 0],
        ],
        rutWidth: 0.07,
        gauge: 1.2,
        wheels: 4,
      },
    ],
    soilMoisture: () => 1,
  })
  for (const sign of [-1, 1]) {
    const strip = g.at(0, sign * 0.6)
    for (const offset of [-0.74, 0.74]) assert(strip - g.at(0, sign * 0.6 + offset * 0.07) > 0.045)
  }
})
