// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { hypot, max, swellNoise } from './surfaces/base.js'

/**
 * Local damp around fountains and spouts. Wind carries the drops away from the source and stretches the wet patch.
 * sources: [x, z, reach] in metres. wind: direction and strength on XZ, one is a light breeze.
 */
export function splash(sources, { wind = [0, 0], reach = 1.6 } = {}) {
  if (!Array.isArray(sources) || !sources.length) throw new RangeError('splash needs at least one source')
  const list = sources.map(([x, z, r = reach]) => { if (!(r > 0) || !Number.isFinite(x + z)) throw new RangeError('A source is [x, z, reach]'); return [x, z, r] }), force = hypot(...wind), u = force ? wind[0] / force : 1, v = force ? wind[1] / force : 0, long = 1 + 0.6 * force
  return (x, z) => {
    let k = 0
    for (const [a, b, r] of list) { const dx = x - a - u * r * 0.45 * force, dz = z - b - v * r * 0.45 * force, l = (dx * u + dz * v) / long, q = dz * u - dx * v; k = max(k, Math.exp(-(l * l + q * q) / (r * r))) }
    if (k < 0.02) return 0
    // An uneven border: some stones stay dry inside the patch, some are wet outside it
    return max(0, Math.min(1, k * (0.75 + 1.1 * swellNoise(x * 1.7, z * 1.7, 71)) + 0.4 * k * (swellNoise(x * 6.1, z * 6.1, 72) - 0.5)))
  }
}
