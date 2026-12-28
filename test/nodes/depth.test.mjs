// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Modified to check sprig displacement and reuse of the relief sampler.
import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Color, InstancedMesh, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene } from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import * as gl from 'groundsjs'
import * as nodes from 'groundsjs/nodes'
import { build, maps, rendererFor } from './build.mjs'

const camera = new PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(0.11, 0.51, 0.23)
camera.lookAt(0, 0, 0)
camera.updateMatrixWorld()

test('a raised bed, holes and the loose gravel edge use the same height and contacts', () => {
  assert.equal(nodes.createGrounds, gl.createGrounds)
  const options = {
    textures: maps(), size: [1.5, 1.5], cell: 0.04, edge: { ragged: 0.01, spill: 0.04 },
    grounds: nodes.createGrounds({ height: (x, z) => x * 0.09 + z * 0.13 }),
    lawn: nodes.ellipse(0, 0, 0.6, 0.6), bed: nodes.ellipse(0, 0, 0.35, 0.42),
    hole: nodes.ellipse(0.36, 0, 0.15, 0.12),
  }
  const a = gl.createGround(options), b = nodes.createGround(options)
  try {
    assert.deepEqual(b.mesh.geometry.attributes.position.array, a.mesh.geometry.attributes.position.array)
    for (let i = -10; i <= 10; i++) assert.equal(b.at(i * 0.07, 0), a.at(i * 0.07, 0))
    assert.equal(b.at(0.36, 0), null)
    b.update(camera, 1.25)
    b.group.traverse(o => {
      if (!o.isMesh) return
      assert.ok(o.material.isNodeMaterial)
      for (const backend of ['webgl', 'webgpu']) assert.match(build(o, backend).fragment, /groundNormal/)
    })
    b.setCover({ near: 0.3, far: 2, colour(x, z, out) { out[3] = 0.3 } })
    b.setQuality('low')
    assert.ok(b.mesh.material.isNodeMaterial)
    assert.doesNotMatch(build(b.mesh).fragment, /groundLoop/)
  } finally { a.dispose(); b.dispose() }
})

test('relief schedules the same wrapped strips, writes both attachments and restores the mesh', async () => {
  const options = { size: [1, 1], cell: 0.1, layers: ['cobbles', { surface: 'sand', mask: x => 0.4 + x }] }
  const a = gl.createSurfaces(options), b = nodes.createSurfaces(options)
  const original = b.mesh.geometry, material = b.mesh.material
  let cache
  const renderer = rendererFor()
  renderer.render = (quad, passCamera) => {
    if (quad.material.isNodeMaterial) assert.ok(passCamera.isOrthographicCamera)
    assert.equal(renderer.getRenderTarget().textures.length, 2)
    assert.equal(renderer.autoClear, false)
    cache = quad
  }
  renderer.compileAsync = async (quad, passCamera) => {
    assert.ok(passCamera.isOrthographicCamera)
    assert.ok(quad.material.isNodeMaterial)
    const active = renderer.getRenderTarget()
    // Three rebinds the compile target across asynchronous pipeline builds.
    await Promise.resolve()
    renderer.setRenderTarget(active)
    cache = quad
  }
  const da = gl.createGroundDepth(a, { quality: 'low' }), db = nodes.createGroundDepth(b, { quality: 'low' })
  try {
    await db.prepare(renderer)
    assert.equal(renderer.getRenderTarget(), null)
    for (const backend of ['webgpu', 'webgl']) {
      const pair = build(cache, backend)
      assert.match(pair.fragment, /ground_paintOut/)
      assert.match(pair.fragment, /ground_shapeOut/)
      assert.match(pair.fragment, /m1 = ground_shapeOut/)
    }
    const view = camera.clone()
    for (const x of [0.11, 0.11, -0.024, -0.28]) {
      view.position.x = x
      const pixels = da.update(renderer, view)
      assert.equal(db.update(renderer, view), pixels)
      assert.equal(renderer.getRenderTarget(), null)
      assert.equal(renderer.autoClear, true)
    }
    assert.equal(db.update(renderer, view), 0)
    db.invalidate()
    assert.ok(db.update(renderer, view) > 0)
    const shoots = b.group.getObjectByName('grounds-joint-sprigs')
    assert.ok(shoots.material.castShadowPositionNode?.isNode)
    for (const backend of ['webgpu', 'webgl']) {
      const { vertex, fragment } = build(b.mesh, backend)
      assert.match(vertex, /texture(SampleLevel|Lod)/)
      // Neighbours, walls, diagonals and the ray march must call a single
      // sampling routine, with all three paint levels still present.
      assert.equal(fragment.match(/(?:fn|float) grounds_heightAt\s*\(/g)?.length, 1)
      assert.ok(fragment.match(/grounds_heightAt\s*\(/g).length >= 15)
      assert.ok(fragment.match(/texture(SampleLevel|Lod)\s*\(/g).length >= 3)
      assert.match(fragment, backend === 'webgpu' ? /@builtin\( frag_depth \)/ : /gl_FragDepth/)
      const cast = new MeshStandardNodeMaterial()
      cast.positionNode = material.castShadowPositionNode
      assert.match(build(new Mesh(b.mesh.geometry, cast), backend).vertex, /texture(SampleLevel|Lod)/)
      const visible = build(shoots, backend).vertex
      assert.match(visible, /ground_vGrass/)
      cast.positionNode = shoots.material.castShadowPositionNode
      const shadow = build(new Mesh(shoots.geometry, cast), backend).vertex
      for (const program of [visible, shadow]) {
        // A late positionLocal = position projects the three unscaled
        // template blades over the entire ground, including culled sites.
        const fitted = [...program.matchAll(/\bpositionLocal = (\w+);/g)].at(-1)?.[1]
        assert.ok(fitted && fitted !== 'position', 'expected a fitted or collapsed sprig')
        assert.ok(program.split(fitted + ' = ').length >= 3, 'both guard and live paths write the fit')
      }
      cast.dispose()
    }
    db.setEnabled(false)
    assert.equal(b.mesh.geometry, original)
    assert.equal(material.castShadowPositionNode, null)
    assert.doesNotMatch(build(b.mesh).fragment, /frag_depth/)
    db.setEnabled(true)
    assert.notEqual(b.mesh.geometry, original)
  } finally {
    db.dispose()
    da.dispose()
    assert.equal(b.mesh.geometry, original)
    assert.equal(b.mesh.material, material)
    a.dispose()
    b.dispose()
  }
})

test('relief can warm its page and visible programs before attaching the ground', async () => {
  for (const backend of ['webgl', 'webgpu']) {
    const renderer = rendererFor(backend)
    const ground = nodes.createSurfaces({ size: [1, 1], cell: 0.1, layers: ['cobbles'] })
    const depth = nodes.createGroundDepth(ground, { quality: 'low' })
    const scene = new Scene()
    const view = { scene, camera }
    let restored = false, pages = 0, visible = 0
    const outer = {}
    renderer.setMRT(outer)
    renderer.setRenderTarget(null, 3, 1)
    renderer.render = () => {
      assert.ok(restored)
      assert.equal(renderer.getRenderTarget().textures.length, 2)
      pages++
    }
    renderer.compileAsync = async (group, eye, lights) => {
      if (group !== ground.group) {
        const page = renderer.getRenderTarget()
        assert.equal(page.textures.length, 2)
        await Promise.resolve()
        renderer.setRenderTarget(page)
        restored = true
        return
      }
      assert.equal(group.parent, null)
      assert.equal(eye, camera)
      assert.equal(lights, scene)
      assert.ok(pages > 0)
      assert.equal(renderer.getRenderTarget(), null)
      assert.equal(renderer.getActiveCubeFace(), 3)
      assert.equal(renderer.getActiveMipmapLevel(), 1)
      assert.equal(renderer.getMRT(), outer)
      await Promise.resolve()
      visible++
    }
    try {
      assert.throws(() => depth.prepare(renderer, { camera }), /scene and camera/)
      await depth.prepare(renderer, view)
      assert.equal(visible, 1)
      assert.equal(depth.update(renderer, camera), 0)
      assert.equal(ground.group.parent, null)
      renderer.compileAsync = async () => { throw new Error('test page error') }
      await assert.rejects(depth.prepare(renderer, view), /test page error/)
      assert.equal(renderer.getRenderTarget(), null)
      assert.equal(renderer.getMRT(), outer)
    } finally { depth.dispose(); ground.dispose() }
  }
})

test('contact projection and blur preserve the XZ orientation on both readback paths', async () => {
  for (const backend of ['webgl', 'webgpu']) {
    const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 1)
    const parent = new Scene()
    parent.add(mesh)
    const calls = []
    const renderer = rendererFor(backend)
    renderer.shadowMap.autoUpdate = true
    renderer.setClearColor(new Color(0x444444), 1)
    renderer.setRenderTarget(null, 3, 1)
    const outer = {}
    renderer.setMRT(outer)
    renderer.autoClear = renderer.autoClearColor = false
    Object.assign(renderer, {
      render(object) {
        assert.equal(renderer.getMRT(), null)
        assert.ok(renderer.autoClearColor)
        const mat = object.overrideMaterial ?? object.material
        assert.ok(mat.isNodeMaterial)
        if (object.isScene) {
          const clone = mesh.clone()
          clone.material = mat
          const pair = build(clone, backend)
          assert.match(pair.fragment, /discard/)
          assert.match(pair.vertex, /instanceIndex|instance_index|gl_InstanceID|nodeAttribute3/)
        } else assert.match(build(object, backend).fragment, /groundLoop/)
        calls.push(mat)
      },
      async readRenderTargetPixelsAsync(rt, x, y, w, h) {
        assert.equal(rt, renderer.getRenderTarget())
        await Promise.resolve()
        const data = new Uint8Array(4 * w * h)
        data[(backend === 'webgl' ? h - 1 : 0) * w * 4] = 255
        return data
      },
    })
    const baked = await nodes.bakeContacts(renderer, [mesh], { size: [1, 1], texel: 0.25 })
    assert.deepEqual(baked.size, [4, 4])
    assert.equal(baked.shade(-0.49, -0.49), 1)
    assert.equal(baked.shade(-0.49, 0.49), 0)
    assert.equal(calls.length, 3)
    assert.equal(mesh.parent, parent)
    assert.ok(mesh.frustumCulled && renderer.shadowMap.autoUpdate)
    assert.equal(renderer.autoClear, false)
    assert.equal(renderer.autoClearColor, false)
    assert.equal(renderer.getMRT(), outer)
    assert.equal(renderer.getActiveCubeFace(), 3)
    assert.equal(renderer.getActiveMipmapLevel(), 1)
    assert.equal(renderer.getClearAlpha(), 1)
    mesh.geometry.dispose()
    mesh.material.dispose()
    mesh.dispose()
  }
})
