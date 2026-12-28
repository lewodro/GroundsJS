// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import { hash4 } from '../src/hash.js'

// Torn chunks slide partway into the bed. The root is deliberately
// darker than the exposed face, even when it receives skylight.
export function fragments(at, density, { count, width, length, radius, colour, flatten, front = 3, ferric = false }) {
  const geo = new T.IcosahedronGeometry(1, 1)
  const pos = geo.attributes.position
  const colours = []
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const light = .51 + .49 * y
    colours.push(light, light, light)
    const cut = .86 + .21 * Math.sin(pos.getX(i) * 13 + 7 * pos.getZ(i))
    pos.setXYZ(i, cut * pos.getX(i), Math.min(.51, y) + .13 * pos.getX(i), cut * pos.getZ(i))
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  geo.computeVertexNormals()
  const mesh = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: .91 }), count)
  mesh.material.customProgramCacheKey = () => 'earth-shard-' + (radius > .2) + '-' + ferric
  mesh.material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 shard;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nshard=(instanceMatrix*vec4(position,1.)).xyz;')
    shader.fragmentShader = 'varying vec3 shard;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `
        #include <color_fragment>
        float grain=fract(4375.*sin(dot(floor(shard*${radius > .2 ? '121.' : '536.'}),vec3(43.,23.,61.))));
        float band=sin(43.*shard.y+6.*shard.x+2.3*grain);
        diffuseColor.rgb*=${radius > .2 ? '.49+grain+.21*band' : '.49+.32*grain+.13*band'};
        ${ferric ? `
        float skin=smoothstep(.008,.053,shard.y+.014*(grain-.5));
        diffuseColor.rgb*=mix(vec3(.58,.22,.077),vec3(1.),skin);
        ` : ''}
      `)
  }
  const pose = new T.Object3D()
  let n = 0
  for (let i = 0; i < count; i++) {
    const [u, v, size, keep] = hash4(i, 0, 1440)
    const x = width * (u - .5), z = front - length * v
    const load = density(x, z)
    if (keep >= load) continue
    const [spin, lean, tone, split] = hash4(i, 0, 1441)
    const r = radius * (.09 + .91 * size ** 3) * (.58 + .53 * load)
    pose.position.set(x, at(x, z) - .09 * r, z)
    pose.rotation.set(.44 * (lean - .5), 6.28 * spin, .71 * (split - .5))
    pose.scale.set(r, flatten * r, (.43 + .51 * lean) * r)
    pose.updateMatrix()
    mesh.setMatrixAt(n, pose.matrix)
    mesh.setColorAt(n++, new T.Color(colour).multiplyScalar(.58 + .85 * tone))
  }
  mesh.count = n
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
