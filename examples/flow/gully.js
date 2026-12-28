// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { createFlow } from '../../src/flow/index.js'
const { abs, sin, cos, max, min } = Math
export function axis(z) {
  return 0.54 * sin(z * 0.58) + 0.56 * max(0, -z - 5)
}
export function bank(x, z) {
  const r = abs(x - axis(z)),
    shoulder = max(0, r - 1.42 - 0.2 * cos(z * 1.14))
  const rough = 0.08 * sin(x * 2 + z) * cos(2 * z) + 0.045 * sin(5 * x - 3 * z) * sin(2 * z + x)
  return (
    -0.29 * z +
    min(3.75 + 0.48 * sin(0.98 * x + z * 0.71) + 0.24 * cos(1.7 * z), shoulder ** 1.39 * 0.54) +
    rough +
    0.12 * sin(x * 0.93 + z * 0.91) * min(1, shoulder)
  )
}
export function gully(n) {
  const f = createFlow({
    resolution: n,
    bed: { at: bank },
    channel: true,
    staticBed: true,
    viscosity: 0.046,
    yieldStress: 32,
    friction: 0.046,
  })
  // Return the first few trunks at different points around the upstream
  // bend. The original packet otherwise exits and re-enters as one raft.
  f.recycle = (b, k) => {
    const lead = b.kind === 'trunk' ? (k % 3 === 1 ? 4 : k % 3 === 0 ? 2 : 0) : 0
    b.z = -11.2 + lead * 0.96
    b.x = axis(b.z) + (lead ? 1.07 * cos(2.4 * k) : ((k % 17) - 8) * 0.125)
  }
  f.flexibleBrush = true
  f.bankGrip = (x, z) => abs(x - axis(z)) > 2.64 + 0.14 * sin(3 * z)
  return { f, source: f.source(axis(-10.6), -10.6, 1.35, 15) }
}

export function populate(f, level, rand) {
  for (let j = 0; j < 5; j++)
    f.add(
      'trunk',
      axis(-8 + j * 0.9) + 1.2 * sin(3 * j),
      -8 + j * 0.9,
      1.8 + 0.34 * j,
      0.098 + 0.017 * j,
      1.24 + 0.52 * cos(3 * j),
    )
  // A lodged tree and windrows at former waterlines.
  f.add('trunk', axis(1.7), 1.7, 5, 0.235, -0.18)
  // Gravel bars exposed on the inside of bends. One parent block with
  // a few smaller fragments, all below the shoulder.
  for (let j = 0; j < [6, 8, 10][level]; j++) {
    const bar = -9 + (j * 19) / ([6, 8, 10][level] - 1)
    const side = j % 2 ? 1 : -1
    const centre = side * (0.6 + rand() * 1.23)
    for (let k = 0; k < 4; k++) {
      const z = bar + (k ? rand() * 1.15 - 0.5 : 0)
      const x = axis(z) + centre + (k ? rand() * 1.1 - 0.55 : 0)
      const r = k ? 0.085 + 0.14 * rand() : 0.28 + 0.18 * rand()
      f.add('stone', x, z, r * (1.12 + 0.31 * rand()), r, rand() * 6)
    }
  }
  for (let j = 0; j < [146, 226, 318][level] + [640, 1420, 2980][level]; j++) {
    const small = j >= [146, 226, 318][level],
      drift = j % 13,
      z = drift * 1.52 - 9.6 + rand() * 1.7
    const x = axis(z) + (drift % 2 ? 1 : -1) * (0.35 + (1.93 * (drift % 5)) / 4) + (rand() - 0.5) * 1.12
    const length = small ? 0.13 + 0.42 * rand() ** 2 : 0.32 + 1.42 * rand() ** 3
    const piece = f.add(
      small ? 'twig' : 'branch',
      x,
      z,
      length,
      length * (0.024 + 0.025 * rand()),
      sin(drift * 4) * 1.12 + (rand() - 0.5) * 2.64,
    )
    // Reserve part of the brush for wrack in grass and behind exposed
    // stones. Keep the same seed stream and total number of tracers.
    if (small && piece && j % 11 === 0) {
      const group = j % 10
      const side = group % 2 ? 1 : -1
      const centre = -6.8 + group * 1.77
      piece.z = centre + (z - drift * 1.52 + 8.75) * 0.83
      const distance = 3.28 + 0.24 * cos(group * 2) + 0.27 * sin(4.3 * j)
      piece.x = axis(centre) + side * distance
      piece.angle = 1.57 + 0.62 * sin(j * 2.7)
      piece.radius *= 1.48
      piece.length *= 1.39
    }
  }
}
