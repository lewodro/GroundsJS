// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Lighting, a continuous ground beyond the study and batched Ways vegetation.
import * as T from 'three'
import { smooth, swellNoise as noise } from '../src/surfaces/base.js'
import { daylight } from './daylight.js'
import { horizon } from './ways-sky.js'
import { leafGeometry, spray, tree, trunk, tuft, twigFan } from './ways-trees.js'

export const SUN = new T.Vector3(-15, 7.3, -9).normalize()
export const TIERS = {
  high:   { dpr: 1.6, pixels: 2400000, shadow: 2048, density: 1, grid: 152, atlas: null },
  medium: { dpr: 1.25, pixels: 1500000, shadow: 1536, density: .68, grid: 120, atlas: 960 },
  low:    { dpr: 1, pixels: 920000, shadow: 1024, density: .38, grid: 88, atlas: 704 }
}
export const qualityOf = key => Object.hasOwn(TIERS, key) ? key : 'high'

export function resize(renderer, camera, quality) {
  const { clientWidth: w, clientHeight: h } = renderer.domElement
  if (!w || !h) return
  const { dpr, pixels } = TIERS[quality]
  renderer.setDrawingBufferSize(w, h, Math.min(devicePixelRatio, dpr, Math.sqrt(pixels / (w * h))))
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}

export function lightStudy(scene, renderer, span, near, far) {
  scene.background = new T.Color(0xd5d6cd)
  scene.fog = new T.Fog(scene.background, near, far)
  scene.environment = daylight()
  scene.environmentIntensity = .32
  horizon(scene, 1, 160, 6)
  renderer.toneMapping = T.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const sun = new T.DirectionalLight(0xffdfb5, 5.2)
  function aim(x, z) {
    sun.target.position.set(x, 0, z)
    sun.position.copy(sun.target.position).addScaledVector(SUN, 35)
  }
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: .5, far: 70 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -.000035
  sun.shadow.radius = 1.25
  scene.add(sun, sun.target, new T.HemisphereLight(0xd5e6ff, 0x9c785a, 1.27))
  // Only a new layout, a different light focus or a new tier needs a depth pass.
  return (quality, x = 0, z = 0) => {
    aim(x, z)
    const size = TIERS[quality].shadow
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.map?.dispose()
      sun.shadow.map = null
      sun.shadow.mapSize.setScalar(size)
    }
    sun.shadow.normalBias = .43 * (2 * span / size)
    renderer.shadowMap.needsUpdate = true
  }
}

export function randomStream(seed) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647
}

// Use a denser grid near the work and spend just a few rings on the distance.
// The same interpolated height seats the grass, verges and small stones.
export function bankGeometry(radius, segments, elevation, palette) {
  const geo = new T.PlaneGeometry(2, 2, segments, segments).rotateX(-Math.PI / 2)
  const { position: p, uv } = geo.attributes
  const rgb = new Float32Array(p.count * 3)
  const coordinate = u => u * radius + u ** 7 * (48 - radius)
  const axis = Array.from({ length: segments + 1 }, (_, i) => coordinate(2 * i / segments - 1))
  const shade = new T.Color(), lo = new T.Color(palette[0]), hi = new T.Color(palette[1])
  for (let k = 0; k < p.count; k++) {
    const x = axis[k % (segments + 1)], z = axis[Math.floor(k / (segments + 1))]
    const patch = noise(x * .54, z * .54, 59), fleck = noise(x * 3, z * 3, 92)
    p.setXYZ(k, x, elevation(x, z), z)
    uv.setXY(k, x * .87 + patch * .17, z * .87 - patch * .14)
    // The light gravel map contributes its grain under the larger patches.
    shade.copy(lo).lerp(hi, smooth(.18, .83, .77 * patch + .23 * fleck))
    shade.multiplyScalar(2.15 + 1.25 * fleck).toArray(rgb, 3 * k)
  }
  geo.setAttribute('color', new T.BufferAttribute(rgb, 3))
  geo.computeVertexNormals()
  function cell(x) {
    let a = 0, b = segments
    while (b - a > 1) {
      const i = (a + b) >> 1
      if (axis[i] <= x) a = i
      else b = i
    }
    return a
  }
  function height(x, z) {
    const i = cell(x), j = cell(z), k = j * (segments + 1) + i
    const u = (x - axis[i]) / (axis[i + 1] - axis[i]), v = (z - axis[j]) / (axis[j + 1] - axis[j])
    const b = k + segments + 1
    return u + v < 1
      ? p.getY(k) * (1 - u - v) + p.getY(k + 1) * u + p.getY(b) * v
      : p.getY(b + 1) * (u + v - 1) + p.getY(k + 1) * (1 - v) + p.getY(b) * (1 - u)
  }
  return { geo, height }
}

// One kit per WebGL context. A new surface replaces only the transforms and bank.
export function sceneryKit(textures, foliage = new T.CanvasTexture(spray(randomStream(347)))) {
  const leaves = new T.MeshLambertMaterial({ map: foliage, side: T.DoubleSide, alphaTest: .39 })
  const herb = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  const bark = new T.MeshStandardMaterial({ roughness: .97 })
  const bed = new T.MeshStandardMaterial({ map: textures.gravel, vertexColors: true, roughness: 1 })
  const brush = new T.MeshLambertMaterial({ side: T.DoubleSide })
  const shapes = [
    [new T.BoxGeometry(), bark], [new T.CylinderGeometry(.68, 1, 1, 6, 1, true), bark],
    [new T.IcosahedronGeometry(1, 0), bark], [tuft(T), herb], [new T.PlaneGeometry(), leaves],
    [leafGeometry(T), herb], [trunk(T), bark], [twigFan(T), brush]
  ]
  return function plant({ bank, quality, seed, winter = false }) {
    const group = new T.Group(), random = randomStream(seed)
    group.name = 'Surroundings'
    const ground = new T.Mesh(bank.geo, bed)
    ground.receiveShadow = true
    group.add(ground)
    const batches = shapes.map(() => [])
    const pose = new T.Object3D(), tint = new T.Color()
    function put(type, x, y, z, w, h, d, colour, yaw = 0, lean = 0, pitch = 0) {
      // Ways emits a separate socket for flared winter limbs. Use the same
      // tapered wood as the smaller branches at study scale.
      if (type === 9) type = 1
      pose.position.set(x, y, z)
      pose.rotation.set(pitch, yaw, lean, 'YXZ')
      pose.scale.set(w, h, d)
      pose.updateMatrix()
      batches[type].push([pose.matrix.clone(), tint.set(colour).multiplyScalar(.82 + random() * .32).clone()])
    }
    function grove(x, z, size = 1) {
      tree(put, random, x, bank.height(x, z), z, .205 * size, 5.6 * size, winter ? 5 : 1)
    }
    function shrub(x, z, size) {
      const y = bank.height(x, z)
      for (let j = 0; j < (quality === 'low' ? 4 : 7); j++) {
        const a = j * 2.4, r = size * random() * .5, h = size * (.3 + .24 * random())
        put(4, x + r * Math.cos(a), y + h, z + r * Math.sin(a), size * 1.47, size * 1.53, 1,
          j % 3 ? 0x758132 : 0x455b29, a, .4 * random(), random() * .74)
      }
    }
    function finish() {
      batches.forEach((batch, type) => {
        if (!batch.length) return
        const mesh = new T.InstancedMesh(...shapes[type], batch.length)
        batch.forEach(([matrix, colour], i) => {
          mesh.setMatrixAt(i, matrix)
          mesh.setColorAt(i, colour)
        })
        mesh.receiveShadow = true
        mesh.castShadow = type !== 3 && type !== 5
        group.add(mesh)
      })
      return {
        group, height: bank.height,
        dispose() {
          group.removeFromParent()
          for (const mesh of group.children) if (mesh.isInstancedMesh) mesh.dispose()
          bank.geo.dispose()
        }
      }
    }
    return { put, grove, shrub, finish, random }
  }
}
