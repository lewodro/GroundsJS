// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Modified to match byte attribute inputs across both node backends.
import { createSurfaces as surfaces } from '../surfaces.js'
import { createGround as baseGround } from '../ground.js'
import { createSurfaceMaterial as surfaceMaterial } from '../material.js'
import { ploughMaterial as plough } from '../furrows.js'
import { nodeMaterial, refresh, sharesLayers, sourceOf } from './material.js'
import { BufferAttribute, MeshStandardMaterial } from 'three'
import { createPaving as pave, createPavingMaterial as pavingMaterial } from '../paving.js'
import { buildPath as path, layRoad as lay } from '../paths/index.js'
import { createStoneField as stones } from '../stone-field.js'
import { createLitter as litter } from '../litter/index.js'
import { grain } from '../litter/grain.js'

export { getSurface, registerSurface, surfaceNames } from '../surfaces/index.js'
export { loadTextures } from '../textures.js'
export { QUALITY } from '../quality.js'
export { createGrounds } from '../height.js'
export { createGroundDepth } from './depth.js'
export { bakeContacts } from './contacts.js'
export { createDeformation } from '../reactive/field.js'
export { createReactiveGround } from './reactive.js'
export { createFlow } from '../flow/index.js'
export { createFlowView } from './flow.js'
export { groundPresets, campGround } from '../index.js'
export { growthModes } from '../moss.js'
export { pavingKinds } from '../paving.js'
export { pathKinds, roadOnBridge, createDrainCut, drainAlongRoad } from '../paths/index.js'
export { ellipse, polygon, corridor, union, maskOf, transition, splash, createWays } from '../index.js'

// Both recipes declare a float. Three's GL fallback infers an integer shader
// input for a raw byte but binds it with vertexAttribPointer, which fails at
// draw time. WebGPU also lacks scalar unorm8. getX preserves normalization
// for wear and the exact 0/1/2 codes for grit. Shared shapes expand once.
function floatChannel(geometry, name) {
  const channel = geometry.getAttribute(name)
  if (channel?.itemSize !== 1 || !(channel.array instanceof Uint8Array)) return
  const values = new Float32Array(channel.count)
  for (let i = 0; i < values.length; i++) values[i] = channel.getX(i)
  geometry.setAttribute(name, new BufferAttribute(values, 1))
}

function convert(object) {
  if (object.isMesh) {
    floatChannel(object.geometry, 'fragmentKind')
    floatChannel(object.geometry, 'wearMask')
    object.material = Array.isArray(object.material)
      ? object.material.map(m => nodeMaterial(m)) : nodeMaterial(object.material)
  }
  if (object.name === 'grounds-blades') object.addEventListener('childadded', convertChild)
}
function convertChild({ child }) { child.traverse(convert) }

// Never pass a public node material into a factory that installs a classic
// shader hook. Let it describe the ground on a private standard material.
function withHost(factory, options) {
  const host = options?.material
  if (!host) return factory(options)
  if (!host.isMeshStandardMaterial || host.isMeshPhysicalMaterial)
    throw new TypeError('GroundsJS nodes: material must be a standard material')
  const result = factory({ ...options, material: new MeshStandardMaterial().copy(host) })
  if (host.isNodeMaterial) nodeMaterial(result.mesh?.material ?? result.material, host)
  return result
}

function ground(result) {
  // Lifted fragments may share the surface closures but have their own
  // hook, for example to omit contact darkening on a shard's upper face.
  const finishes = new Set()
  result.group.traverse(object => {
    convert(object)
    if (object !== result.mesh && sharesLayers(object.material, result.uniforms)) finishes.add(object.material)
  })
  for (const method of ['setQuality', 'setCover']) {
    const apply = result[method]
    result[method] = value => {
      const previous = result.quality
      const children = new Set(result.group.children)
      apply(value)
      if (method === 'setQuality' && result.quality === previous) return
      for (const child of result.group.children) if (!children.has(child)) child.traverse(convert)
      convert(result.mesh)
      refresh(result.mesh.material)
      for (const material of finishes) refresh(material)
    }
  }
  return result
}

export function createSurfaces(options) {
  return ground(withHost(surfaces, options))
}

export function createGround(options) {
  return ground(baseGround(options))
}

export function createPavingMaterial(options) {
  return nodeMaterial(pavingMaterial(options))
}

function paving(result) {
  result.group.traverse(convert)
  result.material = nodeMaterial(result.material)
  return result
}

export function createPaving(options) {
  return paving(pave(options))
}

export function buildPath(kind, points, options, terrain) {
  const result = path(kind, points, options, terrain)
  result.group.traverse(convert)
  return result
}

export function layRoad(road, options) {
  return paving(lay(road, options))
}

export function createStoneField(options) {
  const result = ground(withHost(stones, options))
  const wet = result.setWetness
  result.setWetness = value => {
    // Pools can enter the scene for the first time after construction.
    result.group.addEventListener('childadded', convertChild)
    try { wet(value) }
    finally { result.group.removeEventListener('childadded', convertChild) }
  }
  return result
}

export function createLitter(options) {
  const result = ground(withHost(litter, options))
  // Both LODs and the roots share one material. The deposition factory
  // owns its wet tint and roughness, in addition to the substrate uniforms.
  let pieces
  result.group.traverse(object => {
    if (!pieces && object.isMesh && sourceOf(object.material).onBeforeCompile === grain) pieces = object.material
  })
  if (pieces) {
    const wet = result.setWetness, source = sourceOf(pieces)
    result.setWetness = value => {
      wet(value)
      pieces.color.copy(source.color)
      pieces.roughness = source.roughness
    }
  }
  return result
}

export function createSurfaceMaterial(options) {
  const result = withHost(surfaceMaterial, options)
  const material = nodeMaterial(result.material)
  result.material = material
  for (const method of ['setQuality', 'setCover']) {
    const apply = result[method]
    result[method] = value => {
      if (method === 'setQuality' && result.quality === value) return
      apply(value)
      refresh(material)
    }
  }
  return result
}

export function ploughMaterial(material, options) {
  const source = sourceOf(material)
  if (source !== material) {
    plough(source, options)
    refresh(material)
    return material
  }
  if (!material?.isMeshStandardMaterial || material.isMeshPhysicalMaterial)
    throw new TypeError('GroundsJS nodes: ploughMaterial requires a standard material')
  const raw = new MeshStandardMaterial().copy(material)
  if (!material.isNodeMaterial) raw.onBeforeCompile = material.onBeforeCompile
  const field = plough(raw, options)
  return nodeMaterial(field, material.isNodeMaterial ? material : undefined)
}
