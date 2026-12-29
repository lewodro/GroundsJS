// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Modified to check that the packed near-bed decoder is built once.
import test from 'node:test'
import assert from 'node:assert/strict'
import { FloatType, RenderTarget } from 'three/webgpu'
import { vec4 } from 'three/tsl'
import * as gl from 'groundsjs'
import * as nodes from 'groundsjs/nodes'
import { build } from './build.mjs'

test('height readback bypasses fog on a linear float target', () => {
  const ground = nodes.createReactiveGround({ size: 4, resolution: 128 })
  const target = new RenderTarget(16, 16, { type: FloatType })
  try {
    ground.uniforms.debugView.value = 5
    for (const backend of ['webgl', 'webgpu']) {
      const { fragment } = build(ground.mesh, backend, target, false, vec4(0.12345))
      assert.ok(fragment.includes('0.12345'), 'fog still applies to the colour views')
      assert.equal(fragment.match(/== 5\b/g)?.length, 2, 'also skip fog on raw coordinates')
    }
  } finally { target.dispose(); ground.dispose() }
})

test('baked soles, wheel beds and water use the original imprint grid', () => {
  const options = {
    ...nodes.groundPresets.tractorTrack, size: [1.95, 1.5], cell: 0.031, quality: 'high',
  }
  const a = gl.createSurfaces(options)
  const b = nodes.createSurfaces(options)
  try {
    for (const key of ['gImprint', 'gWheelBed']) {
      assert.deepEqual(b.uniforms[key].value.image.data, a.uniforms[key].value.image.data)
    }
    assert.deepEqual(b.mesh.geometry.attributes.position.array, a.mesh.geometry.attributes.position.array)
    const water = b.group.getObjectByName('grounds-water')
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <normal_fragment_begin>' }
    a.group.getObjectByName('grounds-water').material.onBeforeCompile(shader)
    assert.ok(shader.fragmentShader.includes('mat3(modelViewMatrix)*vec3(wave'), 'imprint ripples must turn with the pool')
    for (const backend of ['webgl', 'webgpu']) {
      assert.match(build(b.mesh, backend).fragment, /groundNormal/)
      assert.match(build(water, backend).fragment, /= indirectSpecular;[\s\S]+1\.65 - /)
    }
  } finally { a.dispose(); b.dispose() }
})

test('moving beds preserve packed samples, tyre travel, history and crust', () => {
  for (const material of ['snow', 'mud', 'sand', 'wetSand']) {
    const options = { material, size: 4, resolution: 128, seed: 33 }
    const a = gl.createReactiveGround(options), b = nodes.createReactiveGround(options)
    const renderer = { domElement: {} }
    const draw = () => b.group.children.forEach(mesh => mesh.onBeforeRender(renderer))
    try {
      draw()
      const bed = b.uniforms.bed.value
      const version = bed.version
      draw()
      assert.equal(bed.version, version)
      for (const ground of [a, b]) {
        ground.stamp({ x: 0.05, z: 0.02 })
        ground.stamp({ kind: 'tyre', x: 0.6, z: -1.6, fromZ: 1.6, width: 0.3, travel: 3.2, slip: 0.38 })
        ground.step(0.25)
        ground.update()
      }
      draw()
      assert.equal(bed.version, version + 1)
      draw()
      assert.equal(bed.version, version + 1)
      for (const x of [0, 7.72, 0.05]) {
        for (const ground of [a, b]) { ground.move(x, 0); ground.update() }
        draw()
        for (const key of ['bed', 'apron', 'trail', 'grains']) {
          assert.deepEqual(b.uniforms[key].value.image.data, a.uniforms[key].value.image.data, key)
        }
        for (const z of [-0.31, 0, 1.11]) {
          assert.deepEqual(b.surfaceAt(x, z), a.surfaceAt(x, z))
          assert.equal(b.at(x + 0.6, z), a.at(x + 0.6, z))
        }
      }
      assert.equal(b.group.children.length, a.group.children.length)
      for (const [i, mesh] of b.group.children.entries()) {
        assert.ok(mesh.material.isNodeMaterial)
        if (mesh.isInstancedMesh)
          assert.deepEqual(mesh.instanceMatrix.array, a.group.children[i].instanceMatrix.array)
        for (const backend of ['webgpu', 'webgl']) {
          const { vertex, fragment } = build(mesh, backend, null, true)
          if (mesh === b.mesh) {
            assert.equal(vertex.match(/bitcast<f32>|uintBitsToFloat/g)?.length, 1)
            assert.ok(vertex.match(/grounds_fineAt\s*\(/g).length >= 4)
          }
          if (backend === 'webgpu') assert.match(fragment, /textureSampleCompare/)
          assert.match(fragment, /0\.499/)
        }
      }
    } finally { a.dispose(); b.dispose() }
  }
})
