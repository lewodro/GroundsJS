// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { Vector3 } from 'three'

// Construction and locomotion share one Y-up datum. The height field always
// describes earth (including the riverbed). No water plane can become a footing.
function elevation(value, name) {
  if (!Number.isFinite(value) || Math.abs(value) > 1e5)
    throw new RangeError(name + ' must return a finite local elevation.')
  return value
}

export function readSite(input) {
  if (input === undefined) input = () => 0
  if (typeof input === 'function') input = { heightAt:input }
  if (typeof input?.heightAt !== 'function') throw new TypeError('Expected heightAt(x, z) or a terrain object with heightAt.')
  const { heightAt, waterAt, ceiling, meshes = [] } = input
  if (ceiling !== undefined) elevation(ceiling, 'ceiling')
  if (!Array.isArray(meshes) || meshes.some(mesh =>
    ['hitsAt','heightAt','lift'].some(key => typeof mesh?.[key] !== 'function')))
    throw new TypeError('Supply terrain colliders with hitsAt, heightAt and lift in meshes.')
  if (waterAt !== undefined && typeof waterAt !== 'function') elevation(waterAt, 'waterAt')
  const soil = (x,z) => elevation(heightAt.call(input,x,z), 'heightAt')
  const water = waterAt === undefined ? undefined : (x,z) => {
    const y = typeof waterAt === 'function' ? waterAt.call(input,x,z) : waterAt
    return y === null ? null : elevation(y, 'waterAt')
  }
  const solids = meshes.slice()
  const ground = solids.length ? (x,z) => {
    let y = soil(x,z)
    for (const mesh of solids) {
      const rock = mesh.heightAt(x,z,ceiling)
      if (rock !== null) y = Math.max(y, elevation(rock,'mesh.heightAt'))
    }
    return y
  } : soil
  return { soil, ground, water, meshes:solids, ceiling }
}

export function distance(value, name) {
  if (!Number.isFinite(value) || value < 0 || value > 1e5)
    throw new RangeError('Use a finite non-negative distance in metres for ' + name + '.')
  return value
}

export function spatialIndex(positions, indices) {
  // Semantic walks may use doubles right up to a shared polyline endpoint.
  const bounds = new positions.constructor(indices.length / 3 * 4)
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  function read(i) {
    a.fromArray(positions, indices[i * 3] * 3)
    b.fromArray(positions, indices[i * 3 + 1] * 3)
    c.fromArray(positions, indices[i * 3 + 2] * 3)
  }
  for (let i = 0; i < indices.length / 3; i++) {
    read(i)
    bounds[4 * i]     = Math.min(a.x, b.x, c.x)
    bounds[4 * i + 1] = Math.min(a.z, b.z, c.z)
    bounds[4 * i + 2] = Math.max(a.x, b.x, c.x)
    bounds[4 * i + 3] = Math.max(a.z, b.z, c.z)
  }
  const query = indexBounds(bounds)
  return (x0,z0,x1,z1,visit) => query(x0,z0,x1,z1,i=>{
    read(i)
    visit(a,b,c,i)
  })
}

// Each triangle, socket or segment occupies one leaf regardless of its
// footprint. Partition the indices, so source IDs keep their original order.
export function indexBounds(bounds) {
  const order = new Uint32Array(bounds.length / 4)
  for (let i=0;i<order.length;i++) order[i]=i
  function build(start, end) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
    for (let j = start; j < end; j++) {
      const k = order[j] * 4
      x0 = Math.min(x0, bounds[k])
      z0 = Math.min(z0, bounds[k + 1])
      x1 = Math.max(x1, bounds[k + 2])
      z1 = Math.max(z1, bounds[k + 3])
    }
    const node = { x0, z0, x1, z1, start, end }
    if (end - start > 8) {
      const axis = x1 - x0 > z1 - z0 ? 0 : 1
      const center = i => bounds[i * 4 + axis] + bounds[i * 4 + axis + 2]
      order.subarray(start, end).sort((i, j) => center(i) - center(j))
      const mid = Math.floor((start + end) / 2)
      node.left = build(start, mid)
      node.right = build(mid, end)
    }
    return node
  }
  const root = build(0, order.length)
  return (x0, z0, x1, z1, visit) => {
    function query(node) {
      if (node.x0 > x1 || node.z0 > z1 || node.x1 < x0 || node.z1 < z0) return
      if (node.left) {
        query(node.left)
        query(node.right)
        return
      }
      for (let j = node.start; j < node.end; j++) {
        const i = order[j], k = 4 * i
        if (bounds[k] > x1 || bounds[k + 1] > z1 || bounds[k + 2] < x0 || bounds[k + 3] < z0) continue
        visit(i)
      }
    }
    query(root)
  }
}

const edge = (a, b, p) => (a.x - p.x) * (b.z - p.z) - (a.z - p.z) * (b.x - p.x)
// For winding counts a ray exactly on a shared edge belongs to one face.
const owns = (a, b) => a.z < b.z || (a.z === b.z && a.x < b.x)
export function crossing(a, b, c, p, halfOpen = false, tolerance = 0) {
  const u = edge(b, c, p), v = edge(c, a, p), w = edge(a, b, p)
  const area = u + v + w
  const limit = -tolerance * area * area
  if (!area || u * area < limit || v * area < limit || w * area < limit) return null
  if (halfOpen && ((!u && owns(b, c) !== (area > 0)) ||
    (!v && owns(c, a) !== (area > 0)) || (!w && owns(a, b) !== (area > 0)))) return null
  return a.y + ((b.y - a.y) * v + (c.y - a.y) * w) / area
}
