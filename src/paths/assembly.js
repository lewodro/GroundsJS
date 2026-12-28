// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'

export const vec = (x, y, z) => new Vector3(x, y, z)
export const xyz = ({ x, y, z }) => ({ x, y, z })
export const tau = Math.PI * 2
const along = (a, b) => new Vector3().subVectors(b, a).normalize()
export function random(key) {
  key = Math.imul(key ^ key >>> 16, 0x7feb352d)
  key = Math.imul(key ^ key >>> 15, 0x846ca68b)
  return ((key ^ key >>> 16) >>> 0) / 4294967296
}

// Batch offsets keep fine joints representable in Float32 far from
// the origin. Plans, bounds and connection points remain in world metres.
class Batch {
  constructor(name, offset) {
    this.name = name
    this.offset = offset
    this.positions = []
    this.normals = []
    this.colors = []
    this.uvs = []
    this.indices = []
    this.tint = new Color()
  }

  vertex(p, n, u, v, tone = 1) {
    const { r, g, b } = this.tint
    const index = this.positions.length / 3
    this.positions.push(p.x - this.offset.x, p.y - this.offset.y, p.z - this.offset.z)
    this.normals.push(n.x, n.y, n.z)
    this.colors.push(r * tone, g * tone, b * tone)
    this.uvs.push(u, v)
    this.box.min.min(p)
    this.box.max.max(p)
    return index
  }

  quad(a, b, c, d) {
    this.indices.push(a, b, c, a, c, d)
  }

  // The cut has its own normals and planar UVs, independent of the side.
  cap(ring, center, axis, reverse, tone = 1) {
    const n = reverse ? axis.clone().negate() : axis
    const u = along(center, ring[0]).projectOnPlane(n).normalize()
    const v = n.clone().cross(u)
    const first = this.vertex(center, n, 0, 0, tone)
    for (const p of ring) {
      const q = p.clone().sub(center)
      this.vertex(p, n, q.dot(u), q.dot(v), tone)
    }
    for (let i = 0; i < ring.length; i++) {
      const a = first + 1 + i, b = first + 1 + (i + 1) % ring.length
      if (reverse) this.indices.push(first, b, a)
      else this.indices.push(first, a, b)
    }
  }

  finish() {
    const geometry = new BufferGeometry()
    const attributes = [['position', this.positions, 3], ['normal', this.normals, 3],
      ['color', this.colors, 3], ['uv', this.uvs, 2]]
    for (const [key, values, width] of attributes) {
      geometry.setAttribute(key, new BufferAttribute(new Float32Array(values), width))
    }
    geometry.setIndex(this.indices)
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    const material = new MeshStandardMaterial({
      name: this.name, vertexColors: true, roughness: this.name === 'metal' ? .53 : .88,
      metalness: this.name === 'metal' ? .42 : 0
    })
    const mesh = new Mesh(geometry, material)
    mesh.position.copy(this.offset)
    mesh.name = this.name
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
}

// Register dimensioned axes and sections first, emit each member into one
// material batch afterwards. The part's triangle range is local to that batch.
export class Assembly {
  constructor(plan) {
    this.plan = plan
    this.full = plan.detail === 'full'
    this.queue = []
    this.counts = new Map()
  }

  add(role, material, color, data, emit) {
    // Dropping decorative members for a low-detail build keeps the same
    // part IDs for consumers that reference them.
    const index = this.counts.get(role) ?? 0
    this.counts.set(role, index + 1)
    const id = role + '-' + index
    const part = { id, role, material, ...data }
    this.plan.parts.push(part)
    this.queue.push({ part, color, emit })
    return part
  }

  compile() {
    const plan = this.plan
    const origin = plan.anchors[0]
    const first = plan.parts[0]
    const offset = vec(origin.x, first.from?.y ?? first.center?.y ?? 0, origin.z).round()
    if (offset.lengthSq() < 256 ** 2) offset.set(0, 0, 0)
    const batches = new Map()
    for (const { part, color, emit } of this.queue) {
      if (!batches.has(part.material)) batches.set(part.material, new Batch(part.material, offset))
      const batch = batches.get(part.material)
      batch.tint.set(color)
      const min = vec(Infinity, Infinity, Infinity), max = vec(-Infinity, -Infinity, -Infinity)
      batch.box = { min, max }
      part.triangleStart = batch.indices.length / 3
      emit(batch)
      part.triangleCount = batch.indices.length / 3 - part.triangleStart
      part.bounds = { min: xyz(min), max: xyz(max) }
    }
    const group = new Group()
    group.name = plan.kind
    for (const batch of batches.values()) group.add(batch.finish())
    return { group, plan }
  }
}
