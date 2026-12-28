// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import { hash4 } from '../src/hash.js'
import { vents } from '../src/surfaces/earth-beds.js'

// Closely packed domes rise out of the damp substrate. Their buried
// sides darken where the neighbouring lobes exclude skylight.
export function pillows(at, cover, high) {
  const shape = new T.IcosahedronGeometry(1, high ? 2 : 1)
  const pos = shape.attributes.position
  const colours = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const r = .96 + .13 * Math.sin(6*x + 7*z) * Math.cos(9*y - 2*z)
    pos.setXYZ(i, r*x, y*r, z*r)
    const light = .31 + .67 * Math.max(0, y) + .29 * (r - 1)
    colours.push(light, light, light)
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 colonyPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n colonyPoint=position;')
    shader.fragmentShader = 'varying vec3 colonyPoint;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `
        #include <color_fragment>
        vec3 q=colonyPoint*vec3(19.,23.,17.);
        vec3 grain=fract(sin(floor(q*2.7)+dot(floor(q*2.7),vec3(17.,41.,53.)))*4317.);
        float hollow=smoothstep(.22,.82,sin(q.x+.7*q.y+2.7*sin(q.z*.31))*cos(q.z+.34*q.x+2.4*sin(q.y*.48)));
        diffuseColor.rgb*=(.59+.73*grain.x)*(1.-.26*hollow);
      `)
  }
  const buds = high ? 6 : 2
  const count = high ? 4000 : 1400
  const mesh = new T.InstancedMesh(shape, material, count * vents.length)
  const tips = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), material, count * vents.length * buds)
  const tipColour = []
  const tipPos = tips.geometry.attributes.position
  for (let i = 0; i < tipPos.count; i++) {
    const gain = .59 + .38 * tipPos.getY(i)
    tipColour.push(gain, gain, gain)
  }
  tips.geometry.setAttribute('color', new T.Float32BufferAttribute(tipColour, 3))
  tips.count = 0
  const pose = new T.Object3D()
  let n = 0
  for (const [a, b, scale] of vents) {
    for (let i = 0; i < count; i++) {
      const [u, v, size, keep] = hash4(i, Math.round(a * 100), 1436)
      const x = a + (u - .5) * 4 * scale, z = b + v * 3.9 * scale
      const damp = cover(x, z)
      if (keep >= damp || damp < .13) continue
      const radius = (.018 + .091 * size ** 2) * (.59 + .64 * damp)
      pose.position.set(x, at(x, z) - .11 * radius, z)
      pose.rotation.y = 31 * keep
      pose.scale.set(radius, radius * (.35 + .38 * keep), radius * .78)
      pose.updateMatrix()
      mesh.setMatrixAt(n, pose.matrix)
      mesh.setColorAt(n++, new T.Color(0x8a923a).multiplyScalar(.49 + .77 * size))
      // Young lobes bud from the exposed shoulders of a parent cushion.
      const centre = pose.position.y
      for (let j = 0; j < buds; j++) {
        const [turn, reach, age, tint] = hash4(i, j, 1780)
        const angle = 6.28 * turn
        const d = .32 + .44 * reach
        const r = radius * (.13 + .22 * age)
        const y = centre + radius * (.35 + .38 * keep) * Math.sqrt(1 - d * d)
        pose.position.set(x + .88 * radius * d * Math.cos(angle), y - .31 * r, z + .88 * radius * d * Math.sin(angle))
        pose.scale.set(r, .75 * r, .82 * r)
        pose.updateMatrix()
        tips.setMatrixAt(tips.count, pose.matrix)
        tips.setColorAt(tips.count++, new T.Color(0x9ca14b).multiplyScalar(.64 + .48 * tint))
      }
    }
  }
  mesh.count = n
  mesh.castShadow = mesh.receiveShadow = true
  tips.castShadow = tips.receiveShadow = true
  return new T.Group().add(mesh, tips)
}

export function sulphur(at, high) {
  const count = high ? 320 : 96
  // The porous base grows into interlocked facets. Only the exposed
  // ends keep their bright colour above the oxide crust.
  const shape = new T.IcosahedronGeometry(1)
  const pos = shape.attributes.position
  const colours = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const cut = 1 - .41 * Math.max(0, y) + .21 * x * z
    pos.setXYZ(i, x * cut + .16 * y, y + .24 * x - .13 * z, z * cut)
    const light = .23 + .95 * Math.max(0, y + .2 * x)
    colours.push(light, light, light * (.72 + .26 * y))
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  const mesh = new T.InstancedMesh(shape,
    new T.MeshStandardMaterial({ roughness: .61, vertexColors: true, flatShading: true }), count * vents.length * 5)
  const pose = new T.Object3D()
  let n = 0
  for (const [a, b, scale] of vents) {
    for (let i = 0; i < count; i++) {
      const [u, v, size, keep] = hash4(i, Math.round(a * 100), 1437)
      const angle = 6.283 * u
      if (keep > .51 + .31 * Math.sin(5 * angle + a)) continue
      const radius = scale * (.14 + .26 * v)
      const dz = radius * Math.sin(angle) / .872
      const x = a + radius * Math.cos(angle) - .52 * dz
      for (let j = 0; j < 5; j++) {
        const [dx, dy, tilt, shade] = hash4(i, j, 1438)
        const px = x + .054 * (dx - .5), pz = b + dz + .054 * (dy - .5)
        const r = (.004 + .012 * size * size) / (1 + .21 * j)
        pose.position.set(px, at(px, pz) + .08 * r, pz)
        pose.rotation.set(1.6 * tilt - .8, angle + dy, 1.4 * dx - .7)
        pose.scale.set(r, r * (.71 + 1.44 * tilt * tilt), .72 * r)
        pose.updateMatrix()
        mesh.setMatrixAt(n, pose.matrix)
        mesh.setColorAt(n++, new T.Color(shade > .78 ? 0xf3dc84 : 0xe7b42a).multiplyScalar(.47 + .64 * shade))
      }
    }
  }
  mesh.count = n
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
