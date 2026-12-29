// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, MeshStandardNodeMaterial, PlaneGeometry, Vector3 } from 'three/webgpu'
import { float } from 'three/tsl'
import * as gl from 'groundsjs'
import * as nodes from 'groundsjs/nodes'
import { build, maps } from './build.mjs'

test('a plough mask stays alive until the last node clone releases it', () => {
  for (const reverse of [false, true]) {
    const material = nodes.ploughMaterial(new MeshStandardNodeMaterial(), { far: 4, mask: () => 1 })
    const copy = material.clone(), next = copy.clone()
    const geo = new PlaneGeometry()
    const texture = m => build(new Mesh(geo, m)).builder.uniforms.fragment.find(u => u.node.value?.isDataTexture).node.value
    const mask = texture(material)
    assert.equal(texture(copy), mask)
    assert.equal(texture(next), mask)
    let releases = 0
    mask.addEventListener('dispose', () => releases++)
    const order = reverse ? [next, copy, material] : [material, copy, next]
    for (const m of order.slice(0, 2)) {
      m.dispose()
      assert.equal(releases, 0)
      assert.equal(texture(order[2]), mask)
    }
    order[2].dispose()
    assert.equal(releases, 1)
    geo.dispose()
  }
})

test('all four masks, weather, deposits and contacts are the same fields used by the original renderer', () => {
  const options = {
    layers: ['sand', { surface: 'pavers', mask: x => 0.3 + x, angle: -0.81, scale: 1.36 },
      { surface: 'lawn', mask: (x, z) => 0.65 + z }, { surface: 'aggregate', mask: x => 0.4 - x }],
    textures: maps(), size: [0.61, 0.47], centre: [-0.12, 0.025],
    damp: x => 0.5 + x, wear: (x, z) => 0.58 - x * z, dust: 0.13, drops: 0.45, wetness: 0.719,
    weather: { moisture: 0.5, soil: 0.4, sand: 0.18, mud: 0.1, snow: 0.33, algae: 0.45, puddles: 0.33, ice: 0.53, frost: 0.5 },
  }
  const a = gl.createSurfaces(options), b = nodes.createSurfaces(options)
  try {
    for (const key of ['gMap', 'gMask', 'gBake1', 'gWashed', 'gDeposit', 'gWeather', 'gMineral']) {
      assert.deepEqual(b.uniforms[key].value.image.data, a.uniforms[key].value.image.data, key)
    }
    const contact = { shape: nodes.ellipse(-0.15, 0.02, 0.04, 0.06), reach: 0.07 }
    for (const ground of [a, b]) {
      ground.setContacts([contact])
      ground.setWear(0.991)
    }
    assert.deepEqual(b.uniforms.gMap.value.image.data, a.uniforms.gMap.value.image.data)
    for (const backend of ['webgl', 'webgpu']) {
      b.setWetness(0.719)
      b.setWear(0.991)
      const { builder, fragment } = build(b.mesh, backend)
      assert.match(fragment, /groundMetalness/)
      const wet = builder.updateNodes.find(n => n.value === 0.719)
      const wear = builder.updateNodes.find(n => n.value === 0.991)
      const version = b.mesh.material.version
      b.setWetness(0.23)
      b.setWear(0.41)
      b.setSun(new Vector3(3, 0, 4))
      wet.update({})
      wear.update({})
      assert.equal(wet.value, 0.23)
      assert.equal(wear.value, 0.41)
      assert.equal(b.mesh.material.version, version)
    }
    a.setWetness(0.23)
    a.setWear(0.41)
    for (let i = -7; i <= 7; i++) {
      const x = -0.12 + i * 0.04, z = i * 0.025
      assert.deepEqual(b.surfaceAt(x, z), a.surfaceAt(x, z))
    }
  } finally { a.dispose(); b.dispose() }
})

test('the node host is retained when replacing masked plough rows', () => {
  const material = new MeshStandardNodeMaterial()
  material.roughnessNode = float(0.417)
  const mesh = new Mesh(new PlaneGeometry(), material)
  assert.equal(nodes.ploughMaterial(material, { far: 4, mask: x => x > 0 ? 1 : 0 }), material)
  const masked = build(mesh).fragment
  assert.match(masked, /grounds_fieldLumps/)
  assert.match(masked, /0\.417/)
  assert.equal(nodes.ploughMaterial(material, { far: 3 }), material)
  const plain = build(mesh).fragment
  assert.ok(plain.length < masked.length)
  assert.match(build(mesh, 'webgl').fragment, /grounds_fieldNoise/)
  assert.throws(() => nodes.ploughMaterial(material, { near: 2, far: 1 }), RangeError)
  mesh.geometry.dispose()
  material.dispose()
})
