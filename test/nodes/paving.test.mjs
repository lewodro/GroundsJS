// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import test from 'node:test'
import assert from 'node:assert/strict'
import * as gl from 'groundsjs'
import * as nodes from 'groundsjs/nodes'
import { build } from './build.mjs'

const road = [[-7, 0], [7, 0]]
const site = { heightAt: (x, z) => 0.02 * x + 0.01 * z }

test('all paths preserve their plans, statistics, bounds and node material ownership', () => {
  for (const kind of nodes.pathKinds) {
    const a = gl.buildPath(kind, road, { detail: 'low' }, site)
    const b = nodes.buildPath(kind, road, { detail: 'low' }, site)
    try {
      assert.deepEqual(b.stats, a.stats, kind)
      assert.deepEqual(b.bounds, a.bounds, kind)
      assert.deepEqual(JSON.parse(JSON.stringify(b.plan)), JSON.parse(JSON.stringify(a.plan)), kind)
      const materials = new Set()
      b.group.traverse(o => {
        if (!o.isMesh) return
        assert.ok(o.material.isMeshStandardNodeMaterial, kind)
        materials.add(o.material)
      })
      let released = 0
      for (const m of materials) m.addEventListener('dispose', () => { released++ })
      b.dispose()
      assert.equal(released, materials.size)
    } finally { a.dispose(); b.dispose() }
  }
})

test('paving and layRoad retain the shared instance transforms, colours, wear and caller material', () => {
  const material = nodes.createPavingMaterial({ bump: 0.281 })
  let released = 0
  material.addEventListener('dispose', () => { released++ })
  for (const kind of Object.keys(nodes.pavingKinds)) {
    const options = { kind, line: [[-0.8, 0], [0.8, 0.2]], seed: 39, look: (x, z, t) => ({ wear: t, damp: 1 - t }) }
    const a = gl.createPaving(options), b = nodes.createPaving({ ...options, material })
    assert.deepEqual(b.stones, a.stones)
    assert.equal(b.material, material)
    const mesh = b.group.getObjectByProperty('isInstancedMesh', true)
    assert.equal(mesh.material, material)
    const { vertex, fragment } = build(mesh)
    assert.match(vertex, /stoneState/)
    assert.match(fragment, /0\.281/)
    assert.match(build(mesh, 'webgl').vertex, /stoneState/)
    a.dispose()
    b.dispose()
  }
  const path = nodes.buildPath('road', road, {}, site)
  const laid = nodes.layRoad(path, { kind: 'slabs', material })
  assert.ok(laid.count > 0)
  assert.equal(laid.material, material)
  path.dispose()
  laid.dispose()
  assert.equal(released, 0)
  material.dispose()
  assert.equal(released, 1)
})

test('all stone patterns include the joint bed, fittings and pools added after the first rain', () => {
  for (const pattern of ['rows', 'walk', 'yellow', 'river', 'lanes', 'fan', 'segment', 'crazy']) {
    const pools = ['fan', 'segment'].includes(pattern)
    const size = pools ? [3.5, 4.6] : pattern === 'walk' ? [3, 3] : [1.2, 1.2]
    const g = nodes.createStoneField({ pattern, size, wetness: 0 })
    try {
      const dry = g.group.children.length
      g.setWetness(0.41)
      if (pools) assert.ok(g.group.children.length > dry, pattern)
      const done = new Set()
      g.group.traverse(o => {
        if (!o.isMesh || done.has(o.material)) return
        done.add(o.material)
        assert.ok(o.material.isMeshStandardNodeMaterial, pattern)
        for (const backend of ['webgl', 'webgpu']) {
          const { fragment } = build(o, backend)
          assert.match(fragment, /groundRoughness/)
          if (o.material.transparent) assert.match(fragment, /groundLoop/)
        }
      })
      g.setWetness(0)
      assert.equal(g.group.children.length, dry)
    } finally { g.dispose() }
  }
})

test('stone wear is a valid four-byte vertex input with the original normalized values', () => {
  const options = { pattern: 'fan', size: [1.2, 1.2] }
  const a = gl.createStoneField(options), b = nodes.createStoneField(options)
  const masks = g => g.group.getObjectsByProperty('isMesh', true)
    .map(o => o.geometry.attributes.wearMask).filter(Boolean)
  try {
    const reference = masks(a), actual = masks(b)
    assert.ok(reference.length > 0)
    assert.equal(actual.length, reference.length)
    for (const [k, attr] of actual.entries()) {
      assert.equal(attr.array.BYTES_PER_ELEMENT, 4)
      assert.equal(attr.count, reference[k].count)
      for (let j = 0; j < attr.count; j++)
        assert.equal(attr.getX(j), Math.fround(reference[k].getX(j)))
    }
  } finally { a.dispose(); b.dispose() }
})
