// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { createGrounds, transition } from '../src/index.js'

const trail = transition((x, z) => Math.abs(x + 0.22 * Math.sin(z * 1.8)) - 0.29, {
  width: 0.48,
  spill: 0.045,
  ragged: 0.125,
  erosion: 0.019,
})
const bank = transition((x, z) => x - 0.21 * Math.sin(z * 1.6), { lip: 0.046, spill: 0.19 })
const kerb = (x, z) => z - 0.31 * x
const shelf = (x, z) => 0.5 - 0.5 * Math.tanh(kerb(x, z) * 64)
const margin = transition((x, z) => x - 0.35 * Math.sin(2 * z), { ragged: 0.44, width: 0.46, spill: 0.22 })
const root = (radius, ...points) => ({ kind: 'root', radius, points })

export const studies = {
  'Worn lawn trail': {
    layers: ['lawn', { surface: 'rammedEarth', mask: trail }],
    patches: 1,
    wear: trail,
    cell: 0.025,
    weather: { wear: trail, soil: 0.24, litter: 0.23, weeds: 0.51, litterMix: [0.57, 0.14, 0.08, 0.21] },
  },
  'Turf over slabs': {
    layers: ['slabs', { surface: 'lawn', mask: bank }],
    cell: 0.021,
    patches: 0.97,
    weather: {
      moisture: 0.65,
      shade: 0.62,
      moss: 0.77,
      soil: 0.32,
      weeds: 1,
      litter: 0.92,
      litterBed: (x, z) => 0.62 * Math.exp(-32 * Math.abs(bank.distance(x, z) - 0.057)),
      litterMix: [0.31, 0.14, 0.06, 0.49],
    },
  },
  'Moss and river stone': {
    layers: ['pebbles'],
    cell: 0.022,
    weather: { moisture: 0.74, shade: 0.76, moss: 1, age: 0.96, wear: (x, z) => 0.22 + 0.2 * Math.cos(x * 7 + z * 2) },
  },
  'Sheltered kerb': {
    layers: ['asphalt', { surface: 'oldConcrete', mask: shelf }],
    cell: 0.016,
    grounds: createGrounds({ height: (x, z) => 0.115 * shelf(x, z) }),
    weather: {
      edge: kerb,
      wind: [0, 1],
      moisture: 0.67,
      algae: 0.57,
      litter: 1,
      litterMix: [0.57, 0.08, 0.22, 0.13],
      wear: (x, z) => (kerb(x, z) < 0 ? 1 : 0.27 + 0.22 * Math.sin(7 * x)),
    },
  },
  'Thaw line': {
    layers: ['forestFloor', { surface: 'snow', mask: margin }],
    weather: { edge: margin.distance, moisture: 0.79, ice: 0.52, frost: 0.37, snow: 0.47, puddles: 0.85, litter: 0.63 },
    cell: 0.024,
  },
  'Root pockets': {
    layers: ['gravel'],
    looseness: 0.86,
    cell: 0.015,
    outcrops: [
      root(0.19, [-1.3, -0.56], [-0.65, -0.14], [-0.18, -0.21], [0.04, 0.18], [0.46, 0.36]),
      root(0.085, [-0.18, -0.21], [-0.29, 0.05], [-0.17, 0.23], [0.17, 0.34]),
      root(0.063, [0.04, 0.18], [0.02, 0.37], [0.19, 0.46], [0.28, 0.6]),
      root(0.039, [-0.29, 0.05], [-0.37, 0.14], [-0.35, 0.27], [-0.43, 0.34]),
      root(0.037, [0.02, 0.37], [-0.045, 0.44], [0.03, 0.59], [0.01, 0.67]),
      root(0.041, [0.24, 0.27], [0.26, 0.41], [0.38, 0.49], [0.51, 0.44]),
      root(0.033, [0.12, -0.36], [0.14, -0.17], [0.24, -0.05]),
      root(0.054, [0.12, -0.36], [0.36, -0.39], [0.57, -0.16]),
      root(0.094, [-0.65, -0.14], [-0.51, 0.21], [-0.16, 0.41], [-0.08, 0.72]),
      root(0.071, [-0.18, -0.21], [0.12, -0.36], [0.49, -0.13], [0.87, -0.08]),
      { kind: 'stone', centre: [0.32, 0.08], radius: 0.12 },
    ],
    weather: { litter: 0.81, litterMix: [0.21, 0.1, 0.13, 0.56], moisture: 0.62, moss: 0.16, soil: 0.12, shade: 0.8 },
  },
}
