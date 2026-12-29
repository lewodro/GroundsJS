// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Modified to check both forms of relief preparation.
// Compile as a consumer through the package export map.
import * as GL from 'groundsjs'
import * as G from 'groundsjs/nodes'
import { createGrounds } from 'groundsjs/height'
import { createPaving } from 'groundsjs/paving'
import { buildPath } from 'groundsjs/paths'
import { createFlow, createFlowView } from 'groundsjs/flow'
import { createReactiveGround } from 'groundsjs/reactive'
import { MeshStandardMaterial, PerspectiveCamera, RenderTarget, Scene, WebGLRenderer, WebGLRenderTarget } from 'three'
import { MeshStandardNodeMaterial, NodeMaterial, WebGPURenderer } from 'three/webgpu'

declare const gpu: WebGPURenderer
declare const gl: WebGLRenderer
declare const textures: G.GroundTextures
const camera = new PerspectiveCamera()
const options: GL.CreateSurfacesOptions = {
  layers: ['sand', { surface: 'lawn', mask: (x, z) => x + z }],
  textures, wetness: 0.3, wear: (x, z) => x * z, quality: 'high',
}
const ground: G.SurfacesGround = G.createSurfaces(options)
const host = new MeshStandardNodeMaterial()
const classic = new MeshStandardMaterial()
const terrain = createGrounds({ height: (x, z) => x - z })
const slope: GL.GroundNormal = [0, 1, 0]
const written: GL.GroundNormal = terrain.normal(0, 1, .035, slope)
declare const presetKey: keyof typeof GL.groundPresets
const possible = GL.createSurfaces(GL.groundPresets[presetKey])
// @ts-expect-error a dynamic preset can have its own imprint grid
GL.createGroundDepth(possible)
if (!possible.grid) GL.createGroundDepth(possible)
const maybeNodes = G.createSurfaces(G.groundPresets[presetKey])
// @ts-expect-error both renderers require proof of a regular mesh
G.createGroundDepth(maybeNodes)
if (!maybeNodes.grid) G.createGroundDepth(maybeNodes)
GL.groundPresets.gardenPath = { layers: ['sand'] }
function prepareIfRegular(value: GL.SurfacesGround) {
  if (!value.grid) GL.createGroundDepth(value)
}
const plain = GL.createSurfaces({ layers: ['slabs'], grounds: terrain, material: classic, weather: null })
GL.createGroundDepth(plain)
const field: Float32Array = GL.readField(plain.uniforms.gMap.value)
G.readField(ground.uniforms.gMap.value, field)
GL.createGroundDepth(GL.createSurfaces(GL.groundPresets.fieldRoad))
GL.createStoneField({ pattern: 'fan', material: classic })
G.createStoneField({ pattern: 'fan', material: host })
G.createLitter({ material: host, weather: null })
GL.createSurfaceMaterial({ layers: ['slabs'], weather: null })
createPaving({ line: [[0, 0], [1, 0]], material: classic })
buildPath('road', [[-2, 0], [2, 0]])
const moving = createReactiveGround({ material: 'mud' })
const classicTarget: WebGLRenderTarget = createFlowView(createFlow({ bed: moving }), gl).target
const imprinted = GL.createSurfaces(GL.groundPresets.tractorTrack)
const columns: number = imprinted.grid.columns
// @ts-expect-error a baked imprint grid cannot also use the depth mesh
GL.createGroundDepth(imprinted)
// @ts-expect-error the same restriction applies to explicit imprints
GL.createGroundDepth(GL.createSurfaces({ layers: ['sand'], imprints: true }))
// @ts-expect-error campGround always builds an imprint grid
GL.createGroundDepth(GL.createSurfaces(GL.campGround()))
// @ts-expect-error the node backend uses the same regular mesh
G.createGroundDepth(G.createSurfaces(G.groundPresets.leafMud))
// @ts-expect-error an object-valued imprint setting also builds a grid
G.createGroundDepth(G.createSurfaces({ layers: ['sand'], imprints: { samples: 2 } }))
const shader: G.SurfaceMaterial = G.createSurfaceMaterial({ ...options, material: host })
const materials: MeshStandardNodeMaterial[] = [
  G.ploughMaterial(new MeshStandardMaterial()), G.ploughMaterial(shader.material),
  G.createPavingMaterial(), G.createStoneField().mesh.material,
  G.createGround({ textures }).mesh.material, ground.mesh.material,
  G.createLitter({ bedType: 'ivy', weather: { growth: 'mint' } }).mesh.material,
]
const paving: G.Paving = G.createPaving({ line: [[0, 0], [1, 0]], material: materials[2] })
const road = G.buildPath('road', [[-2, 0], [2, 0]])
materials.push(G.layRoad(road, { material: paving.material }).material)
if (ground.grid) throw new Error('Expected a regular ground')
const depth = G.createGroundDepth(ground)
const prepared: Promise<void> = depth.prepare(gpu)
const prewarmed: Promise<void> = depth.prepare(gpu, { scene: new Scene(), camera })
// @ts-expect-error a visible precompile also needs the destination scene's lights
depth.prepare(gpu, { camera })
const pixels: number = depth.update(gpu, camera)
const contacts: Promise<G.BakedContacts> = G.bakeContacts(gpu, [ground.mesh], { size: [4, 4] })
const immediate: GL.BakedContacts = GL.bakeContacts(gl, [ground.mesh], { size: [4, 4] })
const snow: G.ReactiveGround = G.createReactiveGround({ material: 'snow' })
const node: NodeMaterial = snow.mesh.material
snow.stamp({ kind: 'tyre', x: 0, z: 0, fromZ: 1 })
const flow: G.Flow = G.createFlow({ resolution: 32, channel: true })
const view = G.createFlowView(flow, gpu)
const nodeTarget: RenderTarget = view.target
createFlowView(createFlow(), gl, { side: 256, light: 'scene' })
G.createFlowView(flow, gpu, { light: 'scene' })
createReactiveGround({ light: 'scene' }).setSun()
G.createReactiveGround({ light: 'daylight' }).setSun()
// @ts-expect-error lighting is a named mode
G.createFlowView(flow, gpu, { light: true })
view.update()
view.dispose()
// @ts-expect-error a classic renderer cannot run a TSL flow view
G.createFlowView(flow, gl)
// @ts-expect-error ground depth requires a ground from the nodes entry
G.createGroundDepth(GL.createSurfaces(options))
// @ts-expect-error readback is asynchronous for both node backends
const sync: G.BakedContacts = G.bakeContacts(gpu, [], { size: [4, 4] })
