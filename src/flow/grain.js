// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'

// A tile of aggregate in material space. Pack slopes, mineral tone and
// inclusion coverage so the hardware can prefilter all four together.
export function aggregate() {
  const n = 512,
    mask = n - 1
  const heights = new Float32Array(n * n)
  const data = new Uint8Array(4 * n * n)
  let seed = 891
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < heights.length; i++) {
    heights[i] = random() * 0.19
    data[i * 4 + 2] = 92 + random() * 72
  }
  for (let i = 0; i < 6700; i++) {
    const x = Math.floor(random() * n),
      y = Math.floor(random() * n)
    const bark = i % 7 === 0
    const radius = 1.1 + random() ** 5 * (bark ? 13 : 7)
    const width = radius * (bark ? 0.16 : 0.46 + 0.52 * random())
    const angle = bark ? 1.57 + (random() - 0.5) * 1.9 : random() * Math.PI
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const tone = bark ? 42 : 62 + 188 * random()
    const bound = Math.ceil(radius)
    for (let j = -bound; j <= bound; j++)
      for (let k = -bound; k <= bound; k++) {
        const u = (k * c + j * s) / radius,
          v = (j * c - k * s) / width
        const d = 1 - u * u - v * v + 0.27 * (random() - 0.5)
        if (d <= 0) continue
        const p = ((y + j) & mask) * n + ((x + k) & mask)
        const h = Math.sqrt(d) * width * 0.49
        if (h < heights[p]) continue
        heights[p] = h + random() * 0.13
        data[p * 4 + 2] = tone
        data[p * 4 + 3] = 255
      }
  }
  for (let i = 0; i < heights.length; i++) {
    const x = i & mask,
      row = i - x
    const dx = heights[row + ((x + 1) & mask)] - heights[row + ((x - 1) & mask)]
    const dy = heights[(i + n) & (n * n - 1)] - heights[(i - n) & (n * n - 1)]
    data[4 * i] = 128 + 125 * Math.tanh(dx)
    data[4 * i + 1] = 128 + 125 * Math.tanh(dy)
  }
  const map = new T.DataTexture(data, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
