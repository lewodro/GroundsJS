// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Called only after the timed interval. Compare raw depths at the same
// world position and retain the old nearest-texel statistic for comparison.
export function compareDepth(f, data, side) {
  const scale = (side - 1) / (f.resolution - 1)
  let mean = 0,
    peak = -1,
    nearest = 0,
    nearestIndex = 0,
    index = 0,
    fine = 0,
    gradient = 0
  for (let i = 0; i < f.depth.length; i++) {
    const x = (i % f.resolution) * scale,
      z = Math.floor(i / f.resolution) * scale
    const a = Math.min(side - 2, Math.floor(x)),
      b = Math.min(side - 2, Math.floor(z))
    const j = 4 * (a + b * side),
      s = x - a,
      t = z - b
    const h00 = data[j],
      h10 = data[j + 4],
      h01 = data[j + 4 * side],
      h11 = data[j + 4 * side + 4]
    const h = (1 - t) * ((1 - s) * h00 + s * h10) + t * ((1 - s) * h01 + s * h11)
    const delta = Math.abs(h - f.depth[i])
    mean += delta
    const offset = Math.abs(data[4 * (Math.round(x) + side * Math.round(z))] - f.depth[i])
    if (offset > nearest) {
      nearest = offset
      nearestIndex = i
    }
    if (delta > peak) {
      peak = delta
      index = i
      fine = h
      gradient = Math.max(h00, h10, h01, h11) - Math.min(h00, h10, h01, h11)
    }
  }
  return {
    mean: mean / f.depth.length,
    nearest,
    nearestX: (nearestIndex % f.resolution) * f.cell - f.size / 2,
    nearestZ: Math.floor(nearestIndex / f.resolution) * f.cell - f.size / 2,
    peak,
    x: (index % f.resolution) * f.cell - f.size / 2,
    z: Math.floor(index / f.resolution) * f.cell - f.size / 2,
    host: f.depth[index],
    fine,
    gradient,
    block: f.block[index],
  }
}
