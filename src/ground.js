// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Changed lawn map ownership to survive material replacements and clones.
import { Color, Group, HalfFloatType, Mesh, MeshStandardMaterial, Vector2, Vector3, Vector4 } from 'three'
import { createBlades } from './blades.js'
import { contactField } from './contacts.js'
import { createGrounds } from './height.js'
import { checkCover, coverMap, fieldMap } from './material.js'
import { ownMaterial } from './ownership.js'
import { buildMesh, LAWN_HEIGHT } from './mesh.js'
import { QUALITY } from './quality.js'
import { createPlants, createStones } from './scatter.js'
import { localSun, patchGround } from './shading.js'
import { swellNoise } from './surfaces/base.js'
import { noiseTexture } from './textures.js'

const clamp = v => Math.max(0, Math.min(1, v))
/** Moves an outline by up to `by` metres in waves of about 60 and 20 cm, so that no edge stays ruler straight. */
export const ragged = (shape, by) => by > 0 ? (x, z) => { const d = shape(x, z); return Math.abs(d) > by * 1.1 ? d : d + by * ((swellNoise(x * 1.7, z * 1.7, 81) - 0.5) * 1.3 + (swellNoise(x * 5.3, z * 5.3, 82) - 0.5) * 0.7) } : shape

/** Complete ground around a height field from createGrounds. See docs/API.md. */
export function createGround({ grounds = createGrounds(), size = [10, 10], centre = [0, 0], cell = 0.08, textures, lawn: outline = null, edge = {}, patches = 0, cover = null, bed = null, hole = null, contacts = [], looseness = 0.45, damp = 0, wetness = 0.2, tint = 0xffffff, bedHeight = 0.12, holeDepth = 0.6, bedColours = [0xe8cfc0, 0xb03a35, 0xc8542e], sun = new Vector3(0.5, 0.6, 0.4), quality = 'high' } = {}) {
  if (!(size[0] > 0 && size[1] > 0 && cell > 0)) throw new RangeError('Size and cell must be positive')
  if (!QUALITY[quality]) throw new RangeError(`Unknown quality "${quality}"`)
  if (!textures) throw new TypeError('Pass the result of loadTextures()')
  const { ragged: rough = 0, spill = 0 } = edge
  if (!(rough >= 0 && rough <= 0.2 && spill >= 0)) throw new RangeError('Invalid lawn edge')
  if (cover) checkCover(cover)
  const initialContacts = contactField(contacts)
  const fn = v => typeof v === 'function' ? v : () => v, isLoose = fn(looseness), isDamp = fn(damp), group = new Group(), noise = noiseTexture()
  group.name = 'grounds'
  const lawn = outline && ragged(outline, rough)
  // Looseness, damp, contact and distance to the lawn
  const x0 = centre[0] - size[0] / 2, z0 = centre[1] - size[1] / 2, info = fieldMap(size, centre, (x, z) => { const d = lawn ? lawn(x, z) : 9; return [clamp(isLoose(x, z) + 0.35 * Math.max(0, 1 - Math.abs(d) / 0.9)), clamp(isDamp(x, z)), 0, Math.max(-9, Math.min(9, d))] }, 0.1, 1024, HalfFloatType)
  const looseAt = (x, z) => info.get(x, z, 0), setContacts = list => info.fill(2, contactField(list))
  if (contacts.length) info.fill(2, initialContacts)
  const uniforms = { gGravel: { value: textures.gravel }, gGravelN: { value: textures.gravelNormal }, gLawn: { value: textures.lawn }, gNoise: { value: noise }, gMap: { value: info.texture }, gBox: { value: new Vector4(x0, z0, size[0], size[1]) }, gSun: { value: sun.clone().normalize() }, gTint: { value: new Color(tint) }, gWet: { value: wetness }, gStones: { value: 0 }, gSpill: { value: spill }, gPatch: { value: clamp(patches) }, gCover: { value: null }, gCoverRange: { value: new Vector2(0, 1) }, gTime: { value: 0 } }
  const setSun = localSun(group, uniforms.gSun)
  const rise = d => { const k = clamp(-d / 0.35); return bedHeight * k * (2 - k) }
  const inHole = (x, z) => !!hole && hole(x, z) < 0, isLawn = (x, z) => !!lawn && lawn(x, z) < 0, isBed = (x, z) => isLawn(x, z) && !!bed && bed(x, z) < 0
  const mesh = new Mesh(buildMesh({ size, centre, cell, grounds, lawn, bed, hole, bedHeight, holeDepth }), null); mesh.receiveShadow = true; mesh.name = 'grounds-surface'; group.add(mesh)
  const plants = bed && bedColours ? createPlants({ at: grounds.at, bed: (x, z) => isLawn(x, z) && !inHole(x, z) ? bed(x, z) : 1, rise, colours: bedColours, centre, size, uniforms }) : null; if (plants) group.add(plants.group)
  let blades = null, stones = null, level = '', covered = null, owner
  function replaceMaterial() {
    const previous = owner
    mesh.material = patchGround(new MeshStandardMaterial({ roughness: 1 }), uniforms, QUALITY[level].relief)
    const next = ownMaterial(mesh.material, false, previous)
    next.keep(info.texture, noise, covered)
    next.onRelease(() => {
      if (owner !== next) return
      mesh.geometry.dispose()
      blades?.dispose()
      stones?.dispose()
      plants?.dispose()
      group.removeFromParent()
    })
    owner = next
    previous?.release()
    if (previous) next.invalidate()
  }
  function setQuality(name) {
    const q = QUALITY[name]; if (!q) throw new RangeError(`Unknown quality "${name}"`); if (name === level) return; level = name
    replaceMaterial()
    if (blades) { group.remove(blades.group); blades.dispose(); blades = null }
    if (lawn) { blades = createBlades({ at: grounds.at, normal: grounds.normal, turf: (x, z) => lawn(x, z) < -0.012 && !isBed(x, z) && !inHole(x, z), centre, size, uniforms, range: q.blades, density: q.density }); group.add(blades.group) }
    if (q.stones && !stones) { stones = createStones({ at: grounds.at, path: (x, z) => !(lawn && lawn(x, z) < 0.03) && !(hole && hole(x, z) < 0.02), loose: looseAt, centre, size }); group.add(stones.group) }
    if (stones) stones.group.visible = q.stones; uniforms.gStones.value = q.stones ? 1 : 0
  }
  const setCover = value => {
    covered = coverMap(value, size, centre, uniforms, owner)
    if (level) replaceMaterial()
  }
  if (cover) setCover(cover)
  setQuality(quality)
  return {
    group, mesh, uniforms, setQuality, setContacts, setCover,
    get quality() { return level },
    /** Height of the walkable surface in metres, or null above a hole and outside the ground. */
    at(x, z) { if (x < x0 || z < z0 || x > x0 + size[0] || z > z0 + size[1] || inHole(x, z)) return null; return grounds.at(x, z) + (isLawn(x, z) ? LAWN_HEIGHT + (isBed(x, z) ? rise(bed(x, z)) : 0) : 0) },
    setSun,
    setWetness(value) { uniforms.gWet.value = clamp(value) },
    update(camera, seconds = 0) { setSun(); uniforms.gTime.value = seconds; blades?.update(camera) },
    dispose: () => owner.release()
  }
}
