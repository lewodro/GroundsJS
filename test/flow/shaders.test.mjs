// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Modified for Flow shader-template regression coverage.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { debrisMaterial, followSurface } from '../../src/flow/debris.js'
import { createBlades } from '../../src/blades.js'
import { patchBankGrassShader } from '../../examples/flow/banks.js'
import { fragment as flow, vertex as skin } from '../../src/flow/skin.js'
import { fragment as reactive } from '../../src/reactive/shaders.js'

test('the flow skin follows its model transform in the colour and shadow passes', () => {
  assert.ok(skin.includes('worldPosition=modelMatrix*vec4(world,1.)'))
  assert.ok(skin.includes('mvPosition=modelViewMatrix*vec4(world,1.)'))
  assert.ok(!flow.includes('cameraPosition-world'))
  assert.ok(flow.includes('mat3(modelViewMatrix)'))
})

test('flow and reactive ground have no fixed daylight when the lights go dark', () => {
  for (const fragment of [flow, reactive]) {
    assert.ok(fragment.includes('directionalLights[0].color'))
    assert.ok(fragment.includes('ambientLightColor'))
    assert.ok(fragment.includes('hemisphereLights[0].skyColor'))
  }
  assert.doesNotMatch(flow, /vec3\(\.93,\.72,-\.48\)|sky\+=\.066/)
  assert.match(flow, /sky=sceneSky\*/)
  assert.match(flow, /lit=mix\([^;]+sceneSky\+sun/)
  for (const term of ['reflected', 'dome']) assert.ok(reactive.includes(term + ' = skyColour *'))
})

function template(id) {
  return {
    uniforms: {},
    vertexShader: T.ShaderLib[id].vertexShader,
    fragmentShader: T.ShaderLib[id].fragmentShader,
  }
}

test('Flow debris variants target installed standard and depth templates with distinct cache keys', () => {
  const variants = [
    ['branch', 'branch', /float streak=sin\(/],
    ['trunk', 'trunk', /float streak=sin\(/],
    ['stone', 'stone', /float vein=sin\(/],
    ['twig', 'twig', /float streak=sin\(/],
    ['clast', 'stone', /float vein=sin\(/],
  ]
  const keys = new Set()
  for (const [supportKind, materialKind, grain] of variants) {
    const material = debrisMaterial(materialKind),
      mesh = new T.InstancedMesh(new T.BoxGeometry(), material, 1)
    followSurface(mesh, new T.Texture(), 10, supportKind)

    const visible = template('standard')
    material.onBeforeCompile(visible, {})
    assert.match(visible.vertexShader, /bark=position;/)
    assert.match(visible.vertexShader, /attribute vec3 support;/)
    assert.match(visible.vertexShader, /textureSize\(skin,0\)/)
    assert.match(visible.vertexShader, /gl_Position=projectionMatrix\*mvPosition;/)
    assert.doesNotMatch(visible.vertexShader, /#include <project_vertex>/)
    assert.match(visible.fragmentShader, /varying float coating;/)
    assert.match(visible.fragmentShader, grain)
    assert.match(visible.fragmentShader, /roughnessFactor=mix\(/)
    if (supportKind === 'twig') assert.match(visible.vertexShader, /float buoyancy=/)
    else assert.match(visible.vertexShader, /vec2 arm=normalize\(axis\.xz\)/)
    if (supportKind === 'clast') assert.match(visible.vertexShader, /y=surface\.x-radius\*\.34;/)

    const depth = template('depth')
    mesh.customDepthMaterial.onBeforeCompile(depth, {})
    assert.match(depth.vertexShader, /attribute vec3 support;/)
    assert.match(depth.vertexShader, /textureSize\(skin,0\)/)
    assert.doesNotMatch(depth.vertexShader, /#include <project_vertex>/)
    assert.doesNotMatch(depth.fragmentShader, /coating/)

    keys.add(material.customProgramCacheKey())
    mesh.geometry.dispose()
    mesh.customDepthMaterial.dispose()
    material.dispose()
  }
  assert.equal(keys.size, variants.length)
})

test('Flow bank grass patch keeps the live blade template valid and applies stain after tone', () => {
  const grass = createBlades({
    at: () => 0,
    normal: () => [0, 1, 0],
    turf: () => 1,
    centre: [0, 0],
    size: [3, 3],
    uniforms: { gNoise: { value: new T.Texture() }, gTime: { value: 0 } },
    range: 3,
    density: 1,
  })
  const camera = new T.PerspectiveCamera()
  camera.position.set(0, 1, 0)
  camera.updateMatrixWorld()
  grass.update(camera)
  assert.ok(grass.group.children.length > 0)

  const material = grass.group.children[0].material,
    shader = template('standard')
  material.onBeforeCompile(shader, {})
  patchBankGrassShader(shader, { value: new T.Texture() })
  assert.match(shader.vertexShader, /float bankStain=smoothstep\(/)
  assert.match(shader.vertexShader, /float bankVigour=texture2D\(/)
  assert.match(shader.vertexShader, /float bankStraw=smoothstep\(/)
  assert.match(shader.vertexShader, /transformed\.z\+=bankStain\*\.14\*t\*t;/)
  assert.match(shader.vertexShader, /vTone=mix\(bankTone,/)
  assert.ok(shader.vertexShader.indexOf('vTone=mix(bankTone,') > shader.vertexShader.indexOf('vec3 transformed ='))
  assert.ok(shader.vertexShader.indexOf('#include <project_vertex>') > shader.vertexShader.indexOf('vTone=mix(bankTone,'))
  assert.equal((shader.vertexShader.match(/\bfloat\s+straw\s*=/g) ?? []).length, 1)
  assert.equal((shader.vertexShader.match(/\bfloat\s+bankStraw\s*=/g) ?? []).length, 1)
  assert.doesNotMatch(shader.vertexShader, /\bfloat\s+vigour\s*=/)

  grass.dispose()
})
