import test from 'node:test'
import assert from 'node:assert/strict'
import { gully, axis, populate } from '../../examples/flow/gully.js'

test('a sustained channel reaches the outlet and balances the discharged volume', () => {
  const { f } = gully(64)
  f.step(12)
  const centre = f.index(0, 0)
  assert.ok(f.stats.discharged > 0)
  for (const z of [-8, -4, 0, 4, 8]) {
    const h = f.depth[f.index(axis(z), z)]
    assert.ok(h > 0.65 && h < 1.6)
  }
  assert.ok(f.v[centre] > f.v[f.index(2.9, 0)])
  let volume = 0
  for (let i = 0; i < f.depth.length; i++) {
    assert.ok(f.depth[i] >= 0)
    volume += (f.depth[i] + f.solid[i]) * f.cell ** 2
  }
  assert.ok(Math.abs(f.stats.supplied - volume - f.stats.discharged) < 0.001)
})
test('holding a transverse trunk raises head by 20 cm and leaves a recovering wake', () => {
  const { f } = gully(64),
    control = gully(64).f
  f.step(10)
  control.step(10)
  const b = f.add('trunk', 0, -2, 3.8, 0.22, 0.04)
  b.held = true
  b.z = 0
  f.step(1)
  control.step(1)
  assert.ok(f.at(0, -0.8) - control.at(0, -0.8) > 0.2)
  const deficit = control.at(0, 1.2) - f.at(0, 1.2)
  assert.ok(deficit > 0.2)
  f.step(2)
  control.step(2)
  assert.ok(Math.abs(control.at(0, 1.2) - f.at(0, 1.2)) < deficit * 0.5)
})
test('a seeded debris surge carries hundreds of bodies and stacks wood', () => {
  const { f } = gully(64)
  let seed = 17
  f.add('trunk', 0, -3, 3.8, 0.22, 0.18)
  populate(f, 0, () => (seed = (seed * 16807) % 2147483647) / 2147483647)
  f.step(9)
  assert.ok(f.bodies.filter((b) => b.vz > 0.5).length > 200)
  assert.ok(f.bodies.some((b) => b.kind === 'branch' && b.stack > 0.05))
})
test('a held log catches a twig and moving the log releases it', () => {
  const { f } = gully(64)
  f.step(10)
  const trunk = f.add('trunk', 0, 0, 3.8, 0.22)
  trunk.held = true
  const twig = f.add('twig', 0, -0.32, 0.32, 0.015, 1.3)
  f.step(0.4)
  assert.equal(twig.vz, 0)
  const z = twig.z
  assert.ok(z < 0)
  trunk.x = 6
  f.step(0.5)
  assert.ok(twig.z > z + 0.2)
})
