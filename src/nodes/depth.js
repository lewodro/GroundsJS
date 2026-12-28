// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Modified to precompile visible relief with the destination scene's lights.
import { Float32BufferAttribute } from 'three'
import { createGroundDepth as depth } from '../depth/index.js'
import { casterPosition, nodeMaterial, refresh, sourceOf } from './material.js'
import { gridCamera, gridPass, offscreen, requireRenderer } from './pass.js'

function pageMesh(quad) {
  if (quad.material.isShaderMaterial) quad.material = gridPass(quad.material)
  return quad
}

function pages(renderer, camera) {
  requireRenderer(renderer)
  if (renderer.logarithmicDepthBuffer)
    throw new Error('GroundsJS nodes: ground depth requires a non-logarithmic depth buffer')
  if (renderer.backend.isWebGLBackend) {
    const ext = renderer.backend.extensions
    if (!ext.has('OES_texture_float_linear') ||
        (!ext.has('EXT_color_buffer_float') && !ext.has('EXT_color_buffer_half_float')))
      throw new Error('GroundsJS nodes: ground depth needs float linear filtering and half-float colour targets')
  }
  const state = {}
  return {
    get autoClear() { return renderer.autoClear },
    set autoClear(value) { renderer.autoClear = value },
    getRenderTarget: () => renderer.getRenderTarget(),
    getActiveCubeFace: () => renderer.getActiveCubeFace(),
    getActiveMipmapLevel: () => renderer.getActiveMipmapLevel(),
    setRenderTarget: (...args) => renderer.setRenderTarget(...args),
    render: quad => offscreen(renderer, () => {
      renderer.autoClear = false
      renderer.render(pageMesh(quad), camera)
    }, state),
  }
}

export function createGroundDepth(ground, options) {
  if (sourceOf(ground.mesh.material) === ground.mesh.material)
    throw new TypeError('GroundsJS nodes: createGroundDepth needs a ground from groundsjs/nodes')

  // Reuse the terrain, state, scatter, fracture and page scheduling of the
  // original depth factory. Only its private material descriptions get
  // decorated. Restore the public node materials even if validation fails.
  const meshes = new Map(), changed = new Set()
  ground.group.traverse(mesh => {
    if (!mesh.isMesh || sourceOf(mesh.material) === mesh.material) return
    meshes.set(mesh, mesh.material)
    mesh.material = sourceOf(mesh.material)
  })
  let api
  try { api = depth(ground, options) }
  finally { for (const [mesh, material] of meshes) mesh.material = material }

  const sprigs = ground.group.getObjectByName('grounds-joint-sprigs')
  if (sprigs) {
    const count = sprigs.geometry.attributes.position.count
    const normal = new Float32Array(count * 3)
    for (let i = 1; i < normal.length; i += 3) normal[i] = 1
    sprigs.geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3))
    sprigs.material = nodeMaterial(sprigs.material)
    sprigs.material.castShadowPositionNode = casterPosition(sprigs.customDepthMaterial)
  }
  const casters = new Map()
  const projection = gridCamera()
  function apply(on) {
    changed.clear()
    for (const [mesh, material] of meshes) {
      if (changed.has(material)) continue
      changed.add(material)
      const caster = mesh.customDepthMaterial
      if (on && caster?.isMeshDepthMaterial) {
        if (!casters.has(caster)) casters.set(caster, casterPosition(caster))
        material.castShadowPositionNode = casters.get(caster)
      } else material.castShadowPositionNode = null
      refresh(material)
    }
  }
  apply(true)
  return {
    setEnabled(on) { api.setEnabled(on); apply(on) },
    invalidate: api.invalidate,
    prepare(renderer, view) {
      if (view !== undefined && (!view?.scene?.isScene || !view?.camera?.isCamera))
        throw new TypeError('GroundsJS nodes: relief preparation needs both a scene and camera')
      const adapter = pages(renderer, projection)
      const prepared = offscreen(renderer, () => {
        let ready
        adapter.compile = quad => { ready = renderer.compileAsync(pageMesh(quad), projection) }
        api.prepare(adapter)
        return Promise.resolve(ready)
      })
      if (!view) return prepared
      // Wait until the page compilation has restored the output target.
      // Populate the active levels and fit the sprigs before Three tests
      // visibility. The group can remain outside the scene until ready.
      const { scene, camera } = view
      return prepared.then(async () => {
        api.update(adapter, camera)
        await renderer.compileAsync(ground.group, camera, scene)
      })
    },
    update(renderer, camera) { return api.update(pages(renderer, projection), camera) },
    dispose() { api.dispose(); apply(false) },
  }
}
