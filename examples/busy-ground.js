// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { campGround } from '../src/index.js'
import { swellNoise } from '../src/surfaces/base.js'

export const focus = { Crossing: [0, 0], Trail: [6.7, 3.55], Fire: [-2.2, -1.7], Verge: [-5.3, -0.74] }

// Only bake the visible footprint and a margin for the wet bank.
export const wideGrid = { size: [36, 22.2], centre: [0, -1], resolution: [181, 112] }

export function busyGround(n = 2, samples = 1, overview = true) {
  const soilMoisture = (x, z) =>
    Math.min(1, 0.118 * n + 1.18 * swellNoise(0.55 * x + 0.35 * z, 0.55 * z - 0.35 * x, 374) - 0.45)
  const walks = Array.from({ length: 6 }, (_, i) => {
    const shift = [-0.246, -0.075, -0.032, 0.017, 0.061, 0.212][i]
    return {
      points: [
        [-21, -9 + shift],
        [-9, -5 + shift],
        [-7, -3 + shift],
        [-2, -0.68 + shift],
        [2, 1.4 + shift],
        [6, 2.1 + shift],
        [8, 5 + shift],
        [18, 10 + shift],
      ],
      stride: 0.662 + 0.013 * i,
      phase: 0.147 * i,
      wander: 0.067,
      depth: 0.005,
      wetDepth: 0.025,
      footAngle: 0.095 + i * 0.011,
    }
  })
  const camp = campGround({
    seed: 382,
    height: (x, z) => 0.071 * (swellNoise(x * 0.96 + z * 0.44, z * 0.96 - x * 0.44, 671) - 0.5),
    soilMoisture,
    masks: {
      mud: soilMoisture,
      straw: (x, z) => swellNoise(x * 0.85, z * 0.85, 47),
      chips: (x, z) => Math.max(0, 1 - Math.hypot(x + 2.2, z + 1.7) / 3.2),
    },
    walks,
    burns: [{ position: focus.Fire, radius: 0.67 }],
    paths: [
      {
        points: [
          [-24, -4],
          [-9, -1.7],
          [-3, 0.2],
          [3, 1.1],
          [11, 1.3],
          [24, 3],
        ],
        width: 3.4,
        gauge: 1.28,
        rutWidth: overview ? 0.09 : 0.106,
        rutDepth: overview ? 0.054 : 0.079,
        wander: 0.15,
        passes: [0, 0.124],
        slip: 0.026,
      },
      {
        points: [
          [-5, 24],
          [0.2, 3],
          [1, -3],
          [8, -24],
        ],
        width: 4,
        gauge: 1.46,
        rutWidth: overview ? 0.17 : 0.18,
        rutDepth: overview ? 0.062 : 0.08,
        wander: 0.18,
        slip: 0.036,
        order: 1,
      },
    ],
    standing: [{ position: [-1, -1.5], radius: 0.38 }],
  })
  // Leave the slumped shoulders exposed in the high-resolution wheel cuts.
  const puddles = { fill: 0.038 * n * n, rutBias: 0.024 * n, minDepth: 0.007 }
  if (!overview) {
    const sample = {}
    puddles.level = (x, z, bottom, spill) =>
      camp.grounds.sample(x, z, sample).rut > 0.45
        ? bottom + 0.027 * n * n * (spill - bottom)
        : bottom + puddles.fill * (spill - bottom)
  }
  return {
    ...camp,
    wetness: 0.1 + 0.047 * n * n,
    imprints: { overview, samples, puddles },
  }
}
