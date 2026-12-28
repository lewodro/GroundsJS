// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { Box3, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';

// Each member owns a random stream. Changing its tessellation cannot move the
// next stone or alter the pattern in another basket.
export function hash(n) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}
export function random(seed) {
  let state = seed | 0;
  return () => hash(state = (state + 0x9e3779b9) | 0) / 4294967296;
}
export function swatch(palette, seed, scale = 1) {
  return new Color(palette[hash(seed + 83) % palette.length])
    .multiplyScalar(scale * (0.89 + hash(seed + 33) / 4294967296 * 0.22));
}

// Separate hard faces without welding normals across broken edges. UVs are
// projected in metres; the local origin preserves small cuts on large maps.
class Batch {
  constructor(material, offset) {
    this.material = material;
    this.offset = offset;
    this.cursor = 0;
    this.normal = new Vector3();
    this.edge = new Vector3();
    this.resize(1536);
  }

  resize(capacity) {
    this.capacity = capacity;
    for (const key of ['position', 'normalData', 'color', 'uv']) {
      const next = new Float32Array(capacity * (key === 'uv' ? 2 : 3));
      if (this[key]) next.set(this[key]);
      this[key] = next;
    }
  }

  vertex(p, tint, smooth) {
    const i = this.cursor++, j = i * 3;
    const x = p.x - this.offset.x, y = p.y - this.offset.y, z = p.z - this.offset.z;
    this.position[j] = x; this.position[j + 1] = y; this.position[j + 2] = z;
    this.part.bounds.expandByPoint(p);
    const n = this.normal;
    if (smooth && p.normal) {
      this.edge.copy(n).lerp(p.normal, smooth).normalize().toArray(this.normalData, j);
    } else n.toArray(this.normalData, j);
    const shade = tint * (p.tone ?? 1);
    this.color[j] = this.base.r * shade;
    this.color[j + 1] = this.base.g * shade;
    this.color[j + 2] = this.base.b * shade;
    this.uv[i * 2] = this.plane === 0 ? z : x;
    this.uv[i * 2 + 1] = this.plane === 1 ? z : y;
  }

  tri(a, b, c, tint = 1, smooth = 0) {
    if (this.cursor + 3 > this.capacity) this.resize(this.capacity * 2);
    const n = this.normal.subVectors(b, a).cross(this.edge.subVectors(c, a));
    if (!(n.lengthSq() > 1e-24)) throw new RangeError('This cut collapsed. Try a wider bend or larger stones.');
    n.normalize();
    const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z);
    this.plane = y >= x && y >= z ? 1 : x > z ? 0 : 2;
    this.vertex(a, tint, smooth);
    this.vertex(b, tint, smooth);
    this.vertex(c, tint, smooth);
    this.part.triangleCount++;
  }

  quad(a, b, c, d, tint, smooth) {
    this.tri(a, b, c, tint, smooth);
    this.tri(a, c, d, tint, smooth);
  }

  mesh() {
    const g = new BufferGeometry();
    for (const name of ['position', 'normal', 'uv', 'color']) {
      const size = name === 'uv' ? 2 : 3;
      const data = this[name === 'normal' ? 'normalData' : name];
      g.setAttribute(name, new BufferAttribute(data.slice(0, this.cursor * size), size));
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const metal = this.material === 'metal';
    const m = new MeshStandardMaterial({
      name: this.material, vertexColors: true, roughness: metal ? 0.54 : 0.93, metalness: metal ? 0.38 : 0,
    });
    const mesh = new Mesh(g, m);
    mesh.name = this.material;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.copy(this.offset);
    return mesh;
  }
}

export function assembler(plan, origin, flush = false) {
  const offset = origin.clone().round();
  // Keep the Float32 rounding of oblique end cuts below the weld tolerance
  // even when a host draws the wall hundreds of metres from its origin.
  if (offset.lengthSq() < (flush ? 64 : 1024) ** 2) offset.set(0, 0, 0);
  const batches = new Map();
  return {
    member(role, fields, color, material = 'stone') {
      if (!batches.has(material)) batches.set(material, new Batch(material, offset));
      const batch = batches.get(material);
      if (batch.cursor > 1500000 || plan.parts.length > 20000) {
        throw new RangeError('This run is too dense. Use larger stones, lower detail or a shorter path.');
      }
      batch.base = color;
      batch.part = {
        id: role + '-' + plan.parts.length, role, material,
        bounds: new Box3(), triangleStart: batch.cursor / 3, triangleCount: 0, ...fields,
      };
      plan.parts.push(batch.part);
      return batch;
    },
    finish() {
      const group = new Group();
      group.name = plan.kind;
      for (const batch of batches.values()) group.add(batch.mesh());
      return { group, plan };
    },
  };
}

const point = (s, y) => ({ s, y });
const mix = (a, b, t) => point(a.s + (b.s - a.s) * t, a.y + (b.y - a.y) * t);

function clip(polygon, p, q) {
  const ds = q.s - p.s, dy = (q.y - p.y) * 1.32;
  const midS = (p.s + q.s) / 2, midY = (p.y + q.y) / 2;
  const out = [];
  let a = polygon.at(-1), da = (a.s - midS) * ds + (a.y - midY) * dy;
  for (const b of polygon) {
    const db = (b.s - midS) * ds + (b.y - midY) * dy;
    if ((da <= 0) !== (db <= 0)) out.push(mix(a, b, da / (da - db)));
    if (db <= 0) out.push(b);
    a = b; da = db;
  }
  return out;
}

export function stoneCells(left, right, base, crest, size, seed, visit) {
  const rng = random(seed);
  const nx = Math.max(1, Math.round((right - left) / size));
  const ny = Math.max(1, Math.round((crest - base) / (size * 0.79)));
  if (nx * ny > 5200) throw new RangeError('Use larger blocks or a shorter path.');
  const dx = (right - left) / nx, dy = (crest - base) / ny;
  const sites = [];
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    sites.push(point(left + (x + 0.5 + 0.78 * (rng() - 0.5)) * dx,
      base + (y + 0.5 + 0.80 * (rng() - 0.5)) * dy));
  }
  const frame = [point(left, base), point(right, base), point(right, crest), point(left, crest)];
  for (const [index, p] of sites.entries()) {
    let polygon = frame;
    const x = index % nx, y = Math.floor(index / nx);
    for (let j = Math.max(0, y - 3); j <= Math.min(ny - 1, y + 3); j++) {
      for (let i = Math.max(0, x - 3); i <= Math.min(nx - 1, x + 3); i++) {
        const q = sites[j * nx + i];
        if (p !== q) polygon = clip(polygon, p, q);
      }
    }
    const clean = polygon.filter((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      return Math.hypot(a.s - b.s, a.y - b.y) > 0.00006;
    });
    visit(clean, hash(seed + index * 641));
  }
}
