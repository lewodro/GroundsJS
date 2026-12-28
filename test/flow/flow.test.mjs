import test from 'node:test'
import assert from 'node:assert/strict'
import { createFlow } from '../../src/flow/index.js'
import { createDeformation } from '../../src/reactive/index.js'

const options = { resolution: 41, size: 10, bed: { at: (x, z) => -0.24 * z } }
function mass(f) {
  let total = 0
  for (let i = 0; i < f.depth.length; i++) {
    assert.ok(f.depth[i] >= 0)
    total += (f.depth[i] + f.solid[i]) * f.cell ** 2
  }
  return total
}
test('fixed steps conserve supplied volume including erosion, drying and a moving obstacle', () => {
  function run(dt) {
    const f = createFlow({ ...options, erosion: 0.12 }),
      s = f.source(0, -4, 0.6, 1)
    const log = f.add('trunk', 0, -2, 3, 0.32)
    log.held = true
    for (let j = 0; j < 6; j++) {
      log.z += 0.2
      if (j === 3) s.rate = 0
      for (let k = 0; k < dt; k++) f.step(1 / dt)
      assert.ok(Math.abs(mass(f) - f.stats.supplied) < 1e-5)
    }
    assert.ok(f.solid.some((x) => x < 0))
    assert.ok(f.solid.some((x) => x > 0))
    return f.depth
  }
  assert.deepEqual(run(30), run(60))
})
test('a pinned jam raises the upstream surface and releases on removal', () => {
  function run(jam) {
    const f = createFlow(options)
    f.source(0, -4, 0.65, 1.8)
    const log = f.add('trunk', 0, jam ? -1 : 4, 9, 0.6)
    log.held = true
    f.step(5)
    return f
  }
  const free = run(false),
    dam = run(true)
  assert.ok(dam.at(0, -1.5) > free.at(0, -1.5) + 0.1)
  dam.bodies[0].z = 4
  dam.step(3)
  assert.ok(dam.at(0, 0) > 0)
})
test('yield arrests a shallow layer and viscosity slows spread', () => {
  function run(yieldStress, viscosity) {
    const f = createFlow({ ...options, yieldStress, viscosity, erosion: 0, drying: 0, deposition: 0 })
    const i = f.index(0, 0)
    f.depth[i] = 0.1
    f.step()
    return f.depth[i]
  }
  assert.ok(Math.abs(run(2000, 0) - 0.1) < 1e-7)
  assert.ok(run(0, 2) > run(0, 0.01))
})
test('a stamped reactive bed alters flow samples and keeps normals unit length', () => {
  const bed = createDeformation({ material: 'mud', resolution: 128, size: 8, relief: 0 })
  const f = createFlow({ ...options, bed }),
    out = {}
  const before = f.at(0, 0)
  bed.stamp({ x: 0, z: 0, width: 0.7, length: 0.8, pressure: 1 })
  f.step()
  assert.ok(f.at(0, 0) < before)
  f.source(0, 0, 0.4, 0.5)
  f.step(0.25)
  assert.equal(f.surfaceAt(0, 0, out), out)
  assert.equal(out.wet, 1)
  assert.equal(out.height, f.at(0, 0))
  assert.ok(Math.abs(Math.hypot(...out.normal) - 1) < 1e-7)
})
test('contact overlay can be removed without disturbing the bed', () => {
  const bed = createDeformation({ material: 'mud', resolution: 128, size: 8, relief: 0 })
  const base = bed.at(0, 0),
    f = createFlow({ ...options, bed }),
    detach = f.attach()
  f.source(0, 0, 0.4, 0.5)
  f.step(0.25)
  assert.ok(bed.at(0, 0) > base)
  assert.equal(bed.surfaceAt(0, 0).wet, 1)
  detach()
  assert.equal(bed.at(0, 0), base)
})
test('free logs lodge across banks, raise head, and delay the front', () => {
  function run(jam) {
    const f = createFlow({
      ...options,
      bed: { at: (x, z) => -0.24 * z + Math.max(0, Math.abs(x) - 1.5) * 1.5 },
    })
    f.source(0, -4, 0.65, 1.8)
    if (jam) for (let i = 0; i < 3; i++) f.add('trunk', 0, -1 + i * 0.65, 4.6, 0.32)
    f.step(8)
    return f
  }
  const free = run(false),
    dam = run(true)
  assert.ok(dam.at(0, -1.5) > free.at(0, -1.5) + 0.07)
  assert.ok(dam.at(0, 2) < free.at(0, 2) - 0.1)
  dam.step(8)
  assert.ok(dam.depth[dam.index(0, 2)] > 0.05)
})
test('drying leaves a fading bank mark and keeps the solids', () => {
  const f = createFlow({ ...options, drying: 0.05, yieldStress: 10000 })
  const i = f.index(0, 0)
  f.depth[i] = 0.02
  f.step()
  assert.equal(f.wet[i], 1)
  f.step(0.5)
  assert.equal(f.depth[i], 0)
  assert.ok(f.wet[i] > 0 && f.wet[i] < 1)
  f.step(3)
  assert.equal(f.wet[i], 0)
  assert.ok(Math.abs(f.solid[i] - 0.02) < 1e-6)
})
test('a moving obstacle transfers volume to its neighbours and emits one immersion', () => {
  let entries = 0
  const f = createFlow({
    size: 10,
    resolution: 41,
    onImmersion: () => entries++,
    drying: 0,
    erosion: 0,
    deposition: 0,
  })
  f.depth.fill(0.3)
  const log = f.add('trunk', 0, -2, 3, 0.18)
  log.held = true
  f.step()
  log.z = 0
  f.step()
  assert.equal(entries, 1)
  assert.ok(f.at(0, 0) < 0.29 && f.at(0, 0.25) > 0.3)
  assert.ok(Math.abs(mass(f) - 0.3 * f.depth.length * f.cell ** 2) < 1e-5)
})
