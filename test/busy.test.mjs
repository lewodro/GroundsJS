import test from 'node:test'
import assert from 'node:assert/strict'
import { createGrounds, createSurfaces, campGround } from '../src/index.js'

const wheel = (angle, depth = 0.03, width = 0.065) => {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return {
    points: [-4, 4].map((t) => [t * c - 0.6 * s, t * s + 0.6 * c]),
    gauge: 1.2,
    rutWidth: width,
    rutDepth: depth,
  }
}
const close = (a, b) => assert(Math.abs(a - b) < 1e-6, `${a} vs ${b}`)

test('coarse even bakes retain the deepest crossing wheel on a slope', () => {
  for (const n of [2, 5])
    for (const turn of [0.21, 0.83, Math.PI / 2]) {
      const paths = Array.from({ length: n }, (_, i) => wheel(i * turn, i ? 0.018 : 0.051))
      const g = createGrounds({ paths, height: (x, z) => 0.16 * x + 0.03 * z })
      close(g.at(0, 0), -0.051)
      const grid = g.bake({ size: [2, 2], resolution: [11, 11], samples: 4 })
      close(grid.query(0, 0).y, -0.051)
      close(grid.rut[60], 1)
      close(grid.wetness[60], g.sample(0, 0).wet)
    }
})
test('successive wheel offsets, independent of lane width, erase early shallow rims', () => {
  const path = wheel(0, 0.019, 0.1)
  for (const width of [2.4, 8]) {
    const g = createGrounds({ paths: [{ ...path, width, passes: [0, 0.073] }] })
    close(g.at(0, -0.073), -0.019)
    assert(g.at(0, 0) > -0.019)
    const back = createGrounds({ paths: [{ ...path, width, passes: [0.073, 0] }] })
    close(back.at(0, 0), -0.019)
  }
})
test('saturated footfalls deepen, mirrored angles persist and repeated traffic hollows the lane', () => {
  const line = {
    points: [
      [0, 0],
      [4, 0],
    ],
    spacing: 0,
    wander: 0,
    depth: 0.009,
    wetDepth: 0.029,
    footAngle: 0.15,
  }
  const make = (m, n) => createGrounds({ walks: Array(n).fill(line), soilMoisture: () => m })
  const dry = make(0, 1),
    wet = make(1, 1),
    busy = make(1, 9)
  assert(wet.at(0.05, 0) < dry.at(0.05, 0) - 0.018)
  assert(busy.at(0.05, 0) < wet.at(0.05, 0) - 0.018)
  close(wet.sample(0, 0).directionZ, -Math.sin(0.15))
  assert(wet.sample(0.7, 0).directionZ > 0)
  assert(wet.sample(0, 0).wet > dry.sample(0, 0).wet)
})
test('invalid dimensions, rotations and fill preferences fail early', () => {
  for (const o of [{ rutDepth: -1 }, { passes: [] }, { passes: [NaN] }])
    assert.throws(() => createGrounds({ paths: [{ ...wheel(0), ...o }] }))
  assert.throws(() =>
    createGrounds({
      walks: [
        {
          points: [
            [0, 0],
            [2, 1],
          ],
          footAngle: Infinity,
        },
      ],
    }),
  )
  assert.throws(() => createGrounds().bake({ resolution: [3, 3], puddles: { rutBias: 1.1 } }))
})

test('masked camp grid agrees with rendered geometry and levels standing points after relief', () => {
  const settings = campGround({
    masks: { chips: 0, straw: (x) => (x > 0 ? 1 : 0), ash: 0.45 },
    height: (x, z) => 0.16 * z,
    paths: [wheel(0)],
    standing: [{ position: [0.5, 0], radius: 0.37 }],
    walks: [
      {
        points: [
          [-2, 0],
          [2, 0],
        ],
        wetDepth: 0.032,
      },
    ],
    soilMoisture: () => 0.87,
  })
  const options = { puddles: { fill: 0.32, rutBias: 0.7 }, samples: 2 }
  const a = settings.bake({ ...options, size: [4, 4], resolution: [101, 101] })
  const view = createSurfaces({ ...settings, size: [4, 4], cell: 0.04, imprints: options })
  for (const [name, values] of Object.entries(a.maps)) assert.deepEqual(values, view.grid.maps[name], name)
  assert(a.maps.chips.every((x) => x === 0))
  assert(a.maps.ash.some((x) => x > 0.2) && a.maps.ash.every((x) => x <= 0.45))
  assert(a.maps.straw.some((x) => x > 0) && a.maps.straw.every((x, k) => k % 101 > 50 || x === 0))
  assert(a.maps.mud.some((x) => x > 0.1))
  const hit = {},
    centre = a.query(0.5, 0).y
  for (let i = 0; i < 36; i++) {
    const x = 0.5 + 0.36 * Math.cos(i),
      z = 0.36 * Math.sin(i)
    assert.equal(view.grid.query(x, z, hit), hit)
    assert(Math.abs(hit.y - centre) < 0.01)
    close(hit.ny, 1)
  }
  view.dispose()
})

test('rut bias raises only enclosed wheel basins and stays below the spill level', () => {
  const g = createGrounds({ height: (x, z) => 0.03 * x + 0.05 * (x * x + z * z), paths: [wheel(0, 0.09)] })
  const bake = (rutBias) => g.bake({ resolution: [151, 151], size: [6, 6], puddles: { fill: 0.3, rutBias } })
  const low = bake(0),
    high = bake(1)
  const full = g.bake({ resolution: [151, 151], size: [6, 6], puddles: true })
  assert(high.puddleLevel.some((y, k) => y > low.puddleLevel[k] + 0.005))
  for (let i = 0; i < high.height.length; i++)
    if (Number.isFinite(high.puddleLevel[i])) {
      assert(high.puddleLevel[i] <= full.puddleLevel[i])
      assert(high.puddleLevel[i] > high.height[i])
    }
})

test('wood is pocketed around the hearth and splinter edges penetrate sloping soil', () => {
  const camp = campGround({ burns: [{ position: [0, 0], radius: 0.56 }], walks: [], masks: { burn: 0 } })
  const { maps, columns, x0, z0, dx, dz } = camp.bake({ size: [5, 5], resolution: [101, 101] })
  assert(maps.chips.some((v) => v > 0.4))
  for (let k = 0; k < maps.chips.length; k++) {
    const d = Math.hypot(x0 + (k % columns) * dx, z0 + Math.floor(k / columns) * dz)
    if (d > 1.64 || d < 0.44) assert.equal(maps.chips[k], 0)
  }
  const bed = (x, z) => 0.32 * x + 0.14 * z
  // Overview omits individual straw and grass. With burn suppressed the
  // remaining triangles belong to the wood layer alone.
  const mesh = camp.layers[0].surface.dress([5, 5], [0, 0], bed, true)
  const p = mesh.geometry.attributes.position
  assert(p.count > 0 && p.count % 12 === 0)
  let min = Infinity,
    max = 0
  for (let i = 0; i < p.count; i += 12) {
    let low = Infinity,
      high = -Infinity
    for (let j = i; j < i + 12; j++) {
      const delta = p.getY(j) - bed(p.getX(j), p.getZ(j))
      low = Math.min(low, delta)
      high = Math.max(high, delta)
    }
    assert(low < 0 && high > 0)
    min = Math.min(min, high - low)
    max = Math.max(max, high - low)
  }
  assert(max > 6 * min)
  mesh.geometry.dispose()
  mesh.material.dispose()
})

test('overview keeps contact and water, excludes the sole atlas and fills hollows outside wheel beds', async () => {
  const { busyGround, wideGrid } = await import('../examples/busy-ground.js')
  const settings = busyGround(4)
  const { size, centre, resolution } = wideGrid
  const view = createSurfaces({ ...settings, size, centre, cell: size[0] / (resolution[0] - 1) })
  assert(!view.uniforms.gSoles)
  assert(view.uniforms.gWheelBed.value.image.width <= 480)
  const grid = settings.bake({ ...wideGrid, ...settings.imprints })
  for (const name of ['height', 'wetness', 'puddleLevel', 'density'])
    assert.deepEqual(view.grid.maps[name], grid.maps[name])
  // Bound shoreline facets to a 20 cm cell diagonal, including clipped edges.
  const vertices = view.group.getObjectByName('grounds-water').geometry.attributes.position.array
  assert.deepEqual(vertices, grid.waterTriangles())
  for (let i = 0; i < vertices.length; i += 3) {
    const j = i % 9 === 6 ? i - 6 : i + 3
    assert(Math.hypot(vertices[i] - vertices[j], vertices[i + 2] - vertices[j + 2]) <= Math.SQRT2 * 0.2 + 1e-5)
  }
  assert(grid.puddleLevel.some((y, k) => Number.isFinite(y) && grid.rut[k] === 0))
  assert(grid.puddleLevel.some((y, k) => Number.isFinite(y) && grid.rut[k] > 0.4))
  view.dispose()
})

test('slipping wheels leave broader shoulders only when the soil yields', () => {
  const path = { ...wheel(0, 0.05, 0.13), slip: 0.04 }
  const ground = createGrounds({ paths: [path], soilMoisture: () => 1 })
  const dry = createGrounds({ paths: [path], soilMoisture: () => 0 })
  let rim = 0
  for (let i = -40; i <= 40; i++) {
    const z = i * 0.01
    rim = Math.max(rim, ground.at(0, z))
    close(dry.at(0, z), 0)
  }
  assert(rim > 0.004)
})

test('rain exposes cut banks above level water in both close cart views', async () => {
  const { busyGround, focus } = await import('../examples/busy-ground.js')
  const settings = busyGround(4, 1, false)
  for (const [x, z] of [focus.Crossing, focus.Verge]) {
    const view = createSurfaces({ ...settings, size: [4.5, 2.9], centre: [x, z - 0.32], cell: 4.5 / 132 })
    const g = view.grid
    const state = view.group.getObjectByName('grounds-surface').geometry.attributes.groundState
    let deep = 0,
      exposed = 0,
      flooded = 0
    const sample = {}
    for (let k = 0; k < g.height.length; k++) {
      const level = g.puddleLevel[k]
      close(state.getX(k), Number.isFinite(level) ? 1 : g.shore[k])
      if (g.rut[k] < 0.7) continue
      settings.grounds.sample(g.x0 + (k % g.columns) * g.dx, g.z0 + Math.floor(k / g.columns) * g.dz, sample)
      assert(-sample.trackLift <= 0.08)
      if (-sample.trackLift >= 0.04) deep++
      if (!Number.isFinite(level)) exposed++
      if (level - g.height[k] > 0.01) flooded++
    }
    assert(deep > 100 && exposed > 50 && flooded > 20)
    const water = view.group.getObjectByName('grounds-water')
    assert.deepEqual(water.geometry.attributes.position.array, g.waterTriangles())
    view.dispose()
  }
})

test('charcoal relief stays local and leaves the other scatter layers in place', () => {
  const debris = (burn) =>
    campGround({ masks: { burn } }).layers[0].surface.dress([4, 4], [0, 0], () => 0, false)
  const all = debris(1),
    other = debris(0)
  for (const name of ['position', 'color']) {
    const a = all.geometry.attributes[name].array,
      b = other.geometry.attributes[name].array
    assert.deepEqual(a.subarray(a.length - b.length), b)
    const coal = a.subarray(0, a.length - b.length)
    assert(coal.every(Number.isFinite))
    if (name === 'position') {
      for (let i = 0; i < coal.length; i += 3) assert(Math.hypot(coal[i], coal[i + 2]) < 0.87)
    } else {
      assert(coal.some((v) => v > 0.2) && coal.some((v) => v < 0.01))
    }
  }
  for (const mesh of [all, other]) {
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
})
