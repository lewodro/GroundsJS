// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { swellNoise } from '../src/surfaces/base.js'
import * as T from 'three'

// A soft sky dome with a brighter bank of cloud opposite the blue zenith.
// WebGLRenderer prefilters this once for the standard materials.
export function daylight(overhead = false) {
  const w = overhead ? 1024 : 256,
    h = w / 2,
    pixels = new Uint16Array(w * h * 4)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const latitude = Math.PI * ((j + 0.5) / h - 0.5),
        longitude = 2 * Math.PI * ((i + 0.5) / w - 0.5)
      const y = Math.sin(latitude),
        x = Math.cos(longitude) * Math.cos(latitude),
        z = Math.sin(longitude) * Math.cos(latitude)
      const cloud = 3.4 * Math.max(0, 0.61 * x + 0.74 * y + 0.28 * z) ** 14
      // Project clouds onto the dome in direction space, including across
      // the longitude seam. A horizontal mirror can see the zenith.
      const cloudBank = overhead
        ? Math.max(
            0,
            0.66 * swellNoise(6 * x + 4 * z, 6 * z - 4 * x, 713) +
              0.24 * swellNoise(17 * x - 9 * z, 17 * z + 9 * x, 876) +
              0.1 * swellNoise(55 * x, 55 * z, 773) -
              0.42,
          ) * 3.2
        : 0
      const light =
        y > 0 ? [1.25 - 0.77 * y + cloud, 1.36 - 0.68 * y + cloud, 1.43 - 0.45 * y + cloud] : [0.19, 0.18, 0.15]
      for (let k = 0; k < 3; k++)
        pixels[(j * w + i) * 4 + k] = T.DataUtils.toHalfFloat(
          overhead && y > 0 ? light[k] * [0.63, 0.8, 1.08][k] + cloudBank : light[k],
        )
      pixels[(j * w + i) * 4 + 3] = T.DataUtils.toHalfFloat(1)
    }
  const sky = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.HalfFloatType)
  sky.mapping = T.EquirectangularReflectionMapping
  sky.needsUpdate = true
  return sky
}

// A fixed outdoor study only needs the gradient and a broad cloud lobe.
// Approximate their filtered response directly, including the horizon
// reflected by water, without generating a cube map on first draw.
export function openSky(group) {
  const materials = new Set()
  group.traverse(object => {
    const m = object.material
    if (!m?.isMeshStandardMaterial || materials.has(m)) return
    materials.add(m)
    const compile = m.onBeforeCompile, key = m.customProgramCacheKey
    m.customProgramCacheKey = () => 'open-sky-' + key.call(m)
    m.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer)
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', `
        #include <lights_fragment_maps>
        vec3 up = geometryNormal * mat3(viewMatrix);
        vec3 ray = reflect(-geometryViewDir,geometryNormal) * mat3(viewMatrix);
        float blur = material.roughness*material.roughness;
        float horizon = smoothstep(-.018-blur,.018+blur,ray.y);
        vec3 sky = vec3(1.25,1.36,1.43)-max(ray.y,0.)*vec3(.77,.68,.45);
        float cloud = max(0.,dot(ray,vec3(.61,.74,.28)));
        sky += (3.4/(1.+8.*blur))*pow(cloud,14./(1.+6.*blur));
        // Resolve a backlit bank of broken clouds only in smooth reflections.
        vec2 plane=ray.xz/max(.09,ray.y);
        float billow=sin(plane.x*4.+sin(plane.y*6.))+
          .54*sin(13.*plane.y+plane.x*3.)+.31*cos(plane.x*25.+plane.y*16.);
        float silver=smoothstep(.55,1.08,billow)*(1.-smoothstep(.05,.17,blur));
        sky+=silver*vec3(2.4,2.24,2.1)*smoothstep(.1,.34,ray.y);
        vec3 ambient = mix(vec3(.19,.18,.15),vec3(.89,1.02,1.24),.5+.5*up.y);
        vec3 reflected = mix(vec3(.19,.18,.15),sky,horizon);
        radiance += .52*mix(reflected,ambient,blur);
        iblIrradiance += PI*.52*ambient;
      `)
    }
  })
}
