// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { DataTexture, LinearFilter, RedFormat } from 'three'

// Estimate sky obscured by opposing banks on the actual triangulated bed.
// Compare both horizons so an open tilted plane receives no cavity shade.
export function skyAccess(geometry, span) {
  const pos = geometry.attributes.position
  const indices = geometry.index.array
  const n = Math.sqrt(indices.length / 6)
  if (!Number.isInteger(n)) throw new Error('Expected a square earth study grid')
  const h = new Float32Array(n * n)
  for (let k = 0; k < h.length; k++) h[k] = .5 * (pos.getY(indices[6 * k]) + pos.getY(indices[6 * k + 2]))
  const shade = new Uint8Array(n * n)
  const directions = [1, n, n + 1, n - 1]
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i
    const limit = Math.min(i, j, n - i - 1, n - j - 1, n * 4 / span)
    let cavity = 0
    for (const step of directions) {
      let left = -Infinity, right = -Infinity
      const scale = n / span * (step === n || step === 1 ? 1 : Math.SQRT1_2)
      for (let r = 1; r <= limit; r *= 2) {
        left = Math.max(left, (h[k - step * r] - h[k]) * scale / r)
        right = Math.max(right, (h[k + step * r] - h[k]) * scale / r)
      }
      cavity += Math.max(0, Math.atan(left) + Math.atan(right))
    }
    shade[k] = Math.round(255 / (1 + .26 * cavity))
  }
  return new DataTexture(shade, n, n, RedFormat)
}

export function shadeHollows(mesh) {
  const map = skyAccess(mesh.geometry, 40)
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  const mat = mesh.material
  const compile = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => key + '-earth-sky'
  mat.onBeforeCompile = shader => {
    compile(shader)
    shader.uniforms.skyAccess = { value: map }
    shader.fragmentShader = 'uniform sampler2D skyAccess;\n' + shader.fragmentShader.replace(
      '#include <aomap_fragment>', `
      #include <aomap_fragment>
      reflectedLight.indirectDiffuse *= texture2D(skyAccess,gWp.xz/40.+.5).r;`)
  }
  mat.addEventListener('dispose', () => map.dispose())
}
