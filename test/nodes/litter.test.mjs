// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Modified to cover WebGLRenderer litter hooks, shoot highlights and ANGLE searches.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as gl from 'groundsjs'
import * as nodes from 'groundsjs/nodes'
import { build, maps } from './build.mjs'

test('all litter beds retain settled positions, both LODs, root support and wet response', () => {
  for (const bedType of ['ivy', 'drift', 'autumn', 'mulch', 'needles', 'verge', 'wall', 'roots', 'crossing']) {
    const options = { bedType, size: [1.15, 0.85], density: 48, quality: 'high', textures: maps() }
    const a = gl.createLitter(options), b = nodes.createLitter(options)
    try {
      a.setWetness(0.75)
      b.setWetness(0.75)
      const tiles = ground => ground.group.getObjectsByProperty('isLOD', true)
      const original = tiles(a), pieces = tiles(b)
      assert.ok(pieces.length > 0, bedType)
      assert.equal(pieces.length, original.length)
      for (const [i, tile] of pieces.entries()) {
        for (const [j, item] of tile.children.entries()) {
          const ref = original[i].children[j]
          assert.ok(item.material.isMeshStandardNodeMaterial)
          assert.deepEqual(item.instanceMatrix.array, ref.instanceMatrix.array)
          assert.deepEqual(item.instanceColor.array, ref.instanceColor.array)
          assert.equal(item.material.roughness, ref.material.roughness)
          assert.ok(item.material.color.equals(ref.material.color))
        }
      }
      for (let k = -4; k <= 4; k++) assert.equal(b.at(k / 10, 0.05), a.at(k / 10, 0.05))
      if (bedType === 'ivy') {
        const root = b.group.children.find(o => o.geometry?.attributes.blade)
        const shader = { vertexShader: '#include <begin_vertex>', fragmentShader: '' }
        original[0].children[0].material.onBeforeCompile(shader, { isWebGLRenderer: true })
        assert.match(shader.vertexShader, /vBlade=leafState.y/)
        assert.match(shader.vertexShader, /vBlade=4\./)
        for (const mesh of [root, pieces[0].children[0]]) {
          assert.ok(!mesh.geometry.hasAttribute('leafState'))
          for (const backend of ['webgl', 'webgpu']) {
            const { vertex, fragment } = build(mesh, backend, null, true)
            assert.doesNotMatch(vertex, /\bblade\b|\bleafState\b/)
            assert.match(vertex, mesh.isInstancedMesh ? /ground_vBlade = 4\.0/ :
              /ground_vBlade = vec3(?:<f32>)?\( 0\.0, 0\.0, 0\.0 \)\.y/)
            assert.match(fragment, /front_facing|gl_FrontFacing/)
            assert.match(fragment, /indirectDiffuse .+0\.18, 0\.13, 0\.035/)
          }
        }
      }
    } finally { a.dispose(); b.dispose() }
  }
})

test('all growth modes retain substrate textures and moss geometry', () => {
  assert.equal(nodes.growthModes, gl.growthModes)
  for (const growth of nodes.growthModes) {
    const options = {
      layers: ['slabs'], size: [1, 1], quality: 'high',
      weather: { growth, moss: 1, age: 1, moisture: 1, shade: 1 },
    }
    const a = gl.createSurfaces(options), b = nodes.createSurfaces(options)
    try {
      assert.deepEqual(b.uniforms.gWeather.value.image.data, a.uniforms.gWeather.value.image.data, growth)
      assert.deepEqual(b.uniforms.gGrowth.value, a.uniforms.gGrowth.value)
      const shoots = ground => ground.group.getObjectByName('grounds-moss')
      const mesh = shoots(b)
      assert.deepEqual(mesh?.geometry.attributes.position.array, shoots(a)?.geometry.attributes.position.array, growth)
      for (const backend of ['webgl', 'webgpu']) {
        const { fragment } = build(b.mesh, backend)
        assert.match(fragment, /groundNormal/)
        if (backend === 'webgl' && ['round', 'mint', 'gold', 'rust'].includes(growth)) {
          // Both the plates and larger colonies need a fresh hash for
          // each neighbour. Older Three versions use a single 9-site loop.
          const scoped = fragment.match(/for \( int groundLoop\d+ = \( - 1 \)[^{]*\{\s*vec2 nodeVar\d+ =/g)
          const flat = fragment.match(/groundLoop\d+ % 3 [^;]*groundLoop\d+ \/ 3 /g)
          assert.ok((scoped ?? flat)?.length >= 2, growth)
        }
        if (mesh) {
          const shoot = build(mesh, backend)
          assert.match(shoot.vertex, /ground_localPoint = position/)
          assert.match(shoot.fragment, /52\.982/)
          assert.match(shoot.fragment, /ground_litterUV\.y/)
        }
      }
    } finally { a.dispose(); b.dispose() }
  }
})
