// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { debris, fragmentFinish } from '../src/surfaces/earth-debris.js'
import { mineralMap } from '../src/mineral.js'
import * as T from 'three'
import { hash4 } from '../src/hash.js'
import { swellNoise as noise } from '../src/surfaces/base.js'

function phase(x, z) {
  return 2 * Math.PI * (x + .15 * noise(x * 5, 3 * z, 81)) / .34
}

// The share overturns the slice towards one lip. Loose sections slump.
export function furrow(x, z) {
  const angle = phase(x, z)
  const slump = noise(x * 1.8, z * .87, 1241)
  const lift = .086 * slump * slump
  const rubble = .087 * (noise(7 * x, 6 * z, 1242) - .5)
  return .18 * noise(x * .36, z * .29, 1149) + rubble + lift * (Math.cos(angle) + .32 * Math.sin(2 * angle))
}

// Mid-sized, embedded earth plugs remain visible past the moving
// fine-grit window. Follow the broken ridge left by the ploughshare.
export function fieldSurface(surface) {
  const furrows = surface.name === 'ploughed'
  function heave(x, z) {
    const row = furrows && Math.cos(phase(x, z))
    const patch = noise(.91 * x, 1.37 * z, 1240)
    return (.13 + .48 * patch) * (furrows ? .57 + .39 * row : .39 + .81 * patch)
  }
  const end = surface.glsl.lastIndexOf('}')
  return {
    ...surface,
    dress: debris(heave, false, true, (x, z) => .17 + .64 * heave(x, z)),
    glsl: surface.glsl.slice(0, end) + `
      ${fragmentFinish}
      if(gState.x<0.){
        s.colour*=vec3(.41,.36,.33)*(.49+.87*gTex(p*3.1,3.1).b);
        s.slope*=1.53;
      }
    }`
  }
}

// Each lifted plug breaks into a core and a fan of smaller crumbs.
function plugShape(high) {
  const shape = new T.IcosahedronGeometry(1, high ? 1 : 0)
  const pos = shape.attributes.position
  const colours = []
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const gain = .52 + .43 * y
    colours.push(gain, gain * .94, gain * .85)
    const x = pos.getX(i), z = pos.getZ(i)
    const cut = .69 + .54 * noise(x * 3 + y, z * 3 - y, 1131)
    pos.setXYZ(i, x * cut, (y + .24 * x * z) * cut, z * cut)
  }
  shape.computeVertexNormals()
  shape.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  return shape
}

export function spoil(at, road, high, turned = false) {
  const pitch = high ? (road ? .21 : .39) : .51
  const count = Math.floor(19 / pitch)
  const dirt = mineralMap()
  dirt.repeat.set(.42, .28)
  const soil = new T.MeshStandardMaterial({
    roughness: .96, vertexColors: true, map: dirt, bumpMap: dirt, bumpScale: .0018,
  })
  // The mineral atlas stores pigment in red and slopes in green and blue.
  soil.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor.rgb*=.33+.94*texture2D(map,vMapUv).r;')
  }
  const obj = new T.Object3D(), tint = new T.Color()
  // Three secondary crumbs for each parent. Keep the subdivision
  // on the parent and use the simpler closed hull for the chips.
  const plugs = new T.InstancedMesh(plugShape(high), soil, 4 * count * count)
  const chips = new T.InstancedMesh(plugShape(false), soil, 12 * count * count)
  plugs.count = chips.count = 0
  for (let i = -count; i < count; i++) {
    for (let j = -count; j < count; j++) {
      const [u, v, r, keep] = hash4(i, j, 1125)
      const x = (i + u) * pitch, z = (j + v) * pitch
      const side = Math.abs(x - .29 * Math.sin(.53 * z) - .08 * Math.sin(1.84 * z))
      const shoulder = road && Math.abs(side - 1.09) < .17
      const lip = road && Math.abs(Math.abs(side - .74) - .21) < .113
      const crown = road && side < .44 && keep < .51 * noise(4 * x, 2 * z, 1450)
      if (road && !shoulder && !lip && !crown && side < 2.12) continue
      const broken = noise(x * .74, z * 1.23, 1126)
      if (!shoulder && !lip && !crown && keep > broken * broken * (road ? .33 : .81)) continue
      if (road && side < 2.12 && keep > .16 + .87 * broken) continue
      const radius = turned ? .028 + (.04 + .025 * Math.cos(phase(x, z))) * r : crown ? .013 + .049 * r * r : lip ? .014 + .081 * r * r : .042 + .107 * r * r
      for (let k = 0; k < 4; k++) {
        const [a, b, c, d] = hash4(i, j, 1127 + k)
        const px = x + radius * k * (a - .37), pz = z + radius * k * (b - .5)
        const size = radius / (1 + k * .87)
        obj.position.set(px, at(px, pz) - .17 * size, pz)
        obj.rotation.set(c - .5, d * 6.28, a - .5)
        obj.scale.set(size, size * (.58 + .53 * b), size * (.65 + .49 * c))
        obj.updateMatrix()
        const mesh = k ? chips : plugs
        mesh.setMatrixAt(mesh.count, obj.matrix)
        mesh.setColorAt(mesh.count++, tint.setHex(road ? 0xb98c67 : 0x9a8578).multiplyScalar(.64 + .86 * d))
      }
    }
  }
  plugs.castShadow = plugs.receiveShadow = chips.castShadow = chips.receiveShadow = true
  return new T.Group().add(plugs, chips)
}

// The plain study mesh shares one diagonal per quad. Rest both ends of a
// stalk on its visible triangles, even across a ridge in the source field.
export function fieldHeight(mesh) {
  const pos = mesh.geometry.attributes.position
  const indices = mesh.geometry.index.array
  // The square grid can change pitch between studies and quality levels.
  const count = Math.sqrt(indices.length / 6)
  return (x, z) => {
    const u = (x + 20) * count / 40, v = (z + 20) * count / 40
    const i = Math.floor(u), j = Math.floor(v)
    const a = u - i, b = v - j, k = 6 * (j * count + i)
    return pos.getY(indices[k]) * (1 - Math.max(a, b)) + pos.getY(indices[k + 2]) * Math.min(a, b)
      + pos.getY(indices[k + (a > b ? 5 : 1)]) * Math.abs(a - b)
  }
}

export function stubble(at, road, high, channel = null) {
  const vertices = [], tint = [], indices = []
  const pitch = channel ? (high ? .088 : .15) : high ? .145 : .24
  const count = Math.floor((channel ? 8 : 19) / pitch)
  for (let i = -count; i < count; i++) {
    for (let j = -count; j < count; j++) {
      const [u, v, keep, axis] = hash4(i, j, 1160)
      const x = (i + u) * pitch, z = (j + v) * pitch
      const side = Math.abs(x - .29 * Math.sin(.53 * z) - .08 * Math.sin(1.84 * z))
      const patch = noise(x * 1.12, z * .61, 1161)
      if (keep > patch ** 2 || (road && side > 1.24 && side < 2)) continue
      let heading = 0
      if (channel) {
        const d = channel(x, z)
        if (d < .16 || d > .49 || keep > .16 * noise(x * 2, z * 2, 1790)) continue
        // Stranded stems follow the local tangent of the receding water.
        heading = Math.atan2(channel(x + .04, z) - channel(x - .04, z),
          channel(x, z - .04) - channel(x, z + .04))
      }
      for (let k = 0; k < 3; k++) {
        const [len, bend, tone, yaw] = hash4(i, j, 1162 + k)
        const angle = channel ? heading + .71 * (yaw - .5) : axis * 2.4 + yaw * 1.6
        const dx = Math.cos(angle), dz = Math.sin(angle)
        const start = vertices.length / 3
        for (let m = 0; m <= 3; m++) {
          const t = m / 3
          const d = (t - .5) * (channel ? .064 + .29 * len : .048 + .19 * len)
          const arc = 4 * t * (1 - t)
          const px = x + d * dx + .064 * (yaw - .5) - .021 * arc * dz * bend
          const pz = z + d * dz + .12 * (bend - .5) + .021 * arc * dx * bend
          const py = at(px, pz) + .001 + .016 * arc * bend
          const w = (channel ? .002 + .004 * tone : .0011 + .0021 * tone) * (1 - .61 * t)
          const c = (channel ? .08 + .26 * tone : .16 + .53 * tone) * (.56 + .44 * arc)
          vertices.push(px - w * dz, py, pz + w * dx, px + w * dz, py + w, pz - w * dx)
          tint.push(c, c * .72, c * .35, c * .64, c * .46, c * .21)
          const n = start + m * 2
          if (m) indices.push(n - 2, n - 1, n, n, n - 1, n + 1)
        }
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

// Seeds survive in the undisturbed pockets between lifted plugs.
export function shoots(at, high) {
  const pos = [], colour = [], triangles = []
  const pitch = high ? .18 : .28
  const n = Math.floor(12 / pitch)
  for (let i = -n; i < n; i++) {
    for (let j = -n; j < n; j++) {
      const [u, v, keep, age] = hash4(i, j, 1731)
      const x = (i + u) * pitch, z = (j + v) * pitch
      const shelter = noise(x * .74, z * 1.23, 1126)
      if (shelter + .32 * keep > .48) continue
      const y = at(x, z) - .009
      for (let k = 0; k < 6 + 9 * age; k++) {
        const [a, b, c, d] = hash4(i, j, 1732 + k)
        const dx = Math.cos(6.28 * a), dz = Math.sin(6.28 * a)
        const base = pos.length / 3
        const length = (.045 + .135 * b) * (.64 + age * .56)
        for (let m = 0; m <= 3; m++) {
          const t = m / 3
          const reach = length * (.07 + t * t * c)
          const width = (.0012 + .0045 * d * d) * (1 - t * t)
          const light = (.15 + .85 * t) * (.52 + .52 * b)
          for (let edge = 0; edge < (m === 3 ? 1 : 2); edge++) {
            const side = edge ? width : -width
            pos.push(x + dx * reach - dz * side + .019 * t * t, y + length * t * (1 - .78 * t * c), z + dz * reach + dx * side)
            colour.push((.11 + .16 * d) * light, .34 * light, .065 * light)
          }
          const q = base + 2 * m
          if (m) triangles.push(q - 2, q - 1, q)
          if (m && m < 3) triangles.push(q, q - 1, q + 1)
        }
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colour, 3))
  geo.setIndex(triangles)
  geo.computeVertexNormals()
  const leaves = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
  leaves.castShadow = leaves.receiveShadow = true
  return leaves
}
