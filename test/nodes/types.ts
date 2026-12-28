// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Modified to check both forms of relief preparation.
// Compile as a consumer through the package export map.
import * as GL from 'groundsjs'
import * as G from 'groundsjs/nodes'
import { MeshStandardMaterial, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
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
view.update()
view.dispose()
// @ts-expect-error a classic renderer cannot run a TSL flow view
G.createFlowView(flow, gl)
// @ts-expect-error ground depth requires a ground from the nodes entry
G.createGroundDepth(GL.createSurfaces(options))
// @ts-expect-error readback is asynchronous for both node backends
const sync: G.BakedContacts = G.bakeContacts(gpu, [], { size: [4, 4] })
