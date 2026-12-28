// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Survey one connected street, then continue its garden branch into the court.
import { buildPath, pathKinds } from '../src/paths/index.js'
import { preparePath } from '../src/paths/line.js'
import { corridor, union } from '../src/shapes.js'

export const stops = {
  street: 'Street', junction: 'Junction', garden: 'Garden path', court: 'Paved court'
}
export const kinds = {
  road: 'Street', roadJunction: 'Junction', roundabout: 'Roundabout', driveway: 'Driveway',
  drain: 'Drain', plaza: 'Paved court', paving: 'Slab path', stonePath: 'Garden path',
  stepping: 'Stepping stones', edging: 'Edging'
}
const pair = ({ x, z }) => [x, z]

// A rounded line takes its opening tangent from a short run of the curve.
// Align that measured tangent, including the full width of the kerbs.
function continueFrom({ position, direction }, width, offsets) {
  const guide = preparePath(offsets.map(([x, z]) => ({ x, z })), width)
  const across = guide.at(0, 1)
  const angle = Math.atan2(direction.z, direction.x) - Math.atan2(-across.x, across.z)
  const c = Math.cos(angle), s = Math.sin(angle)
  return offsets.map(([x, z]) => [position.x + x * c - z * s, position.z + x * s + z * c])
}
function strip(sections, width) {
  const samples = sections.filter((_, i) => i % 4 === 0 || i === sections.length - 1)
  return corridor(samples.map(row => pair(row.center)), width)
}
function section(sections, station, side = 0, up = 0) {
  const row = sections.find(s => s.station >= station) ?? sections.at(-1)
  return [row.center.x + side * row.across.x, row.center.y + up, row.center.z + side * row.across.z]
}

export function neighbourhood(detail) {
  const junction = buildPath('roadJunction', [[0, 3.8], [0, -3.8]], {
    width: 3.4, shoulderWidth: .29, branchWidth: 1.65, branchLength: 2.85, branchCrossfall: 0,
    branchShoulderWidth: .12, cornerRadius: .94, levelY: .09, detail
  })
  const { streetWidth, branchWidth } = junction.plan.junction
  const [start, end, branch] = junction.plan.connectors
  function approach(socket, points) {
    return buildPath('road', continueFrom(socket, streetWidth, points), {
      ...socket.road, startY: socket.position.y, width: socket.width, detail, blockLength: .74
    })
  }
  const street = approach(start, [[0, 0], [0, 2.6], [1.32, 6.7], [4.1, 11], [4.65, 16.3], [3.7, 21]])
  const lane = approach(end, [[0, 0], [0, 3.3], [-1.25, 7.3], [-4.3, 12.5], [-5.1, 20.5]])
  const gardenLine = continueFrom(branch, branch.width, [[0, 0], [1.42, 0], [4.15, -.98], [5.64, -1.1], [7, -.91]])
  const garden = buildPath('stonePath', gardenLine, {
    profile: 'flags', width: branch.width, gap: .013, stoneSize: .42, detail, seed: 319
  }, () => branch.position.y - .022)
  const [entrance, exit] = garden.plan.connectors
  const origin = exit.position, axis = exit.direction, length = 5.7, width = 5.1
  const courtAt = (u, v) => [origin.x + u * axis.x - v * axis.z, origin.z + u * axis.z + v * axis.x]
  const court = buildPath('plaza', [pair(origin), courtAt(length, 0)], {
    pattern: 'medallion', width, levelY: origin.y, settSize: detail === 'low' ? .208 : .15, detail
  })
  const courtEdge = (x, z) => {
    const dx = x - origin.x, dz = z - origin.z
    return Math.max(Math.abs(dx * axis.x + dz * axis.z - length / 2) - length / 2,
      Math.abs(dz * axis.x - dx * axis.z) - width / 2)
  }
  const south = street.plan.road.sections, north = lane.plan.road.sections, flags = garden.plan.stonePath.sections
  const main = strip([...south.slice().reverse(), ...north], streetWidth)
  const spur = corridor([[0, 0], pair(entrance.position)], branchWidth)
  const path = strip(flags, branch.width)
  function verge(x, z) {
    const a = main(x, z), b = spur(x, z)
    // A round return outside the two kerbs, clear of the junction flare.
    const blend = Math.max(0, 1.1 - Math.abs(a - b))
    return Math.min(Math.min(a, b) - blend * blend / 4.4, path(x, z), courtEdge(x, z))
  }
  const [cx, cz] = courtAt(-.48, -.21), [tx, tz] = courtAt(3, .015)
  const views = {
    street: [section(south, 9.5, -.46, 1.19), section(south, 3.9, -.31)],
    junction: [[-1.32, 1.42, 3.28], [1.68, .08, -.31]],
    garden: [section(flags, .24, .12, .91), section(flags, 3.8, -.02, .05)],
    court: [[cx, 1.92, cz], [tx, origin.y, tz]]
  }
  // On narrow screens look along the opening instead of cropping both arms.
  const portrait = {
    street: [section(south, 9.5, -.43, 1.35), section(south, 2.1, -.32)],
    junction: [[-1.11, 1.76, 1.87], [2.41, .07, -.05]]
  }
  return { paths: [street, junction, lane, garden, court], verge, views, portrait,
    garden: flags, court: { at: courtAt, length, width, y: origin.y, yaw: -Math.atan2(axis.z, axis.x) } }
}

// Keep the ten documented stand-alone studies and the near inspection URL.
export function isolated(kind, detail) {
  if (!pathKinds.includes(kind)) return neighbourhood(detail)
  const line = [[0, 5], [.54, 0], [0, -5]]
  const [points, opts, span] = {
    road: [[[1.9, 10], [0, 3], [.2, -3], [-2.7, -11]], { sidewalk: 'both' }, 7.4],
    roadJunction: [[[0, 7], [0, -7]], { arms: 4 }, 5],
    roundabout: [[[0, 0], [0, 9]], { arms: 4 }, 11],
    driveway: [line, {}, 2.1], drain: [[[0, 5], [0, -5]], {}, .47],
    plaza: [[[0, 4], [0, -4]], { pattern: 'medallion' }, 4],
    paving: [line, {}, 1.6], stonePath: [line, {}, 1.45],
    stepping: [line, {}, .87], edging: [line, {}, .22]
  }[kind]
  const item = buildPath(kind, points, { ...opts, detail })
  const plan = item.plan
  let verge = corridor(points, span)
  if (kind === 'road') verge = strip(plan.road.sections, plan.road.overallWidth)
  if (kind === 'roadJunction') verge = union(verge, corridor([[-4.7, 0], [4.7, 0]], 2.3))
  if (kind === 'roundabout') verge = union((x, z) => Math.hypot(x, z) - 6,
    corridor([[0, -9], [0, 9]], 5), corridor([[-9, 0], [9, 0]], 5))
  if (kind === 'plaza') verge = (x, z) => Math.max(Math.abs(x) - 2, Math.abs(z) - 4)
  const eye = kind === 'roundabout' ? [[2.24, 2.35, 7.6], [-.3, 0, .6]]
    : span > 3 ? [[.81, 1.38, 4.05], [0, 0, -.38]]
    : [[.65, .71, 2.75], [points[1][0], 0, .19]]
  return { paths: [item], verge, views: { [kind]: eye } }
}

export function pathView(layout, focus, near, portrait = false) {
  const key = Object.hasOwn(layout.views, focus) ? focus : Object.keys(layout.views)[0]
  const [eye, target] = (portrait && layout.portrait?.[key]) || layout.views[key]
  if (!near) return { eye, target }
  const position = eye.map((n, i) => target[i] * .62 + n * .38)
  position[1] = Math.max(.39, position[1])
  return { eye: position, target }
}
