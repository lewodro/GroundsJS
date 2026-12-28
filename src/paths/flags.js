// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { Vector3 } from 'three';
import { addStone, compileStone } from './slab.js';
import { preparePath } from './line.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const option = (value, fallback, min, max) => clamp(Number.isFinite(value) ? value : fallback, min, max);
const elevation = (surface, i) => typeof surface === 'number' ? surface : surface[i];

function block(site, role, start, end, left, right, bed, crown, bevel, fields) {
  const corners = [];
  for (let i = 0; i < 8; i++) {
    const p = site.at(i & 1 ? end : start, i & 4 ? right : left);
    const y = elevation(i & 2 ? crown : bed, (i & 1) + ((i & 4) >> 1));
    corners.push(new Vector3(p.x, y, p.z));
  }
  const { midBed = bed, midCrown = crown, midStation = (start + end) / 2, split = false, ...rest } = fields;
  const details = { stationStart: start, stationEnd: end, ...rest };
  if (split) {
    const middle = [];
    for (let i = 0; i < 4; i++) {
      const p = site.at(midStation, i & 2 ? right : left);
      middle.push(new Vector3(p.x, elevation(i & 1 ? midCrown : midBed, i >> 1), p.z));
    }
    const fraction = (midStation - start) / (end - start);
    if (middle.some((p, i) => p.distanceTo(corners[i * 2].clone().lerp(corners[i * 2 + 1], fraction)) > 1e-5)) {
      details.middle = middle;
    }
  }
  addStone(site.plan, role, corners, bevel, details);
  if (role === 'slab') {
    const surfaces = site.plan.surfaces ??= [];
    const id = site.plan.parts.at(-1).name;
    const surface = points => surfaces.push({ id, role, points: points.map(({x,y,z}) => ({x,y,z})) });
    if (details.middle) {
      const m = details.middle;
      surface([corners[2],m[1],m[3],corners[6]]);
      surface([m[1],corners[3],corners[7],m[3]]);
    } else surface([corners[2],corners[3],corners[7],corners[6]]);
  }
}

// Half-length cells permit alternating stretcher bonds, including half blocks
// at the two ends. No tiny remainder is ever left at the end of the run.
function runs(length, target, stagger, visit, closed = false) {
  const count = 2 * Math.max(1, Math.round(length / target));
  const first = closed && stagger ? 1 : 0;
  for (let i = first; i < count + first;) {
    const next = Math.min(count + first, i + ((i === 0 && stagger) ? 1 : 2));
    visit(length * i / count, length * next / count, next - i === 2);
    i = next;
  }
}

function fitSlab(site, corners, midpoints) {
  const center = corners.reduce((sum, p) => ({ x: sum.x + p.x / 4, z: sum.z + p.z / 4 }), { x: 0, z: 0 });
  const probes = [0, 1, 3, 2].map(i => {
    const x = center.x + 0.8 * (corners[i].x - center.x);
    const z = center.z + 0.8 * (corners[i].z - center.z);
    return { x, z, y: site.ground({ x, z }) };
  });
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < 4; i++) {
    const a = probes[i], b = probes[(i + 1) % 4];
    nx += (a.y - b.y) * (a.z + b.z);
    ny += (a.z - b.z) * (a.x + b.x);
    nz += (a.x - b.x) * (a.y + b.y);
  }
  if (Math.abs(ny) < 1e-8) throw new RangeError('This slab is too narrow on the inside of the bend.');
  const centerY = site.ground(center);
  const all = [...corners, ...midpoints, ...probes];
  const n = Math.ceil(Math.hypot(corners[0].x - corners[2].x, corners[0].z - corners[2].z) / 0.3);
  for (let i = 1; i < n; i++) {
    for (const [a, b] of [[corners[0], corners[2]], midpoints, [corners[1], corners[3]]]) {
      all.push({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n });
    }
  }
  const plane = all.map(p => centerY - (nx * (p.x - center.x) + nz * (p.z - center.z)) / ny);
  const residuals = all.map((p, i) => (p.y ?? site.ground(p)) - plane[i]);
  const lift = 0.028 + Math.max(0, ...residuals);
  const embed = Math.max(0.052, 0.025 - Math.min(...residuals));
  return {
    crown: plane.slice(0, 4).map(h => h + lift), bed: plane.slice(0, 4).map(h => h - embed),
    midCrown: plane.slice(4, 6).map(h => h + lift), midBed: plane.slice(4, 6).map(h => h - embed),
    topY: centerY + lift
  };
}

// A straight fitted approach has one plane through both terminal cuts.
// The fixed edge, including its cross slope, is never lifted to clear a
// high spot. Solve for the free end or reject two incompatible bearings.
function pavingDatum(site, options) {
  const {plan, at, length, ground} = site;
  const {startY, endY, crossSlope = 0} = options;
  if (startY === undefined && endY === undefined && options.crossSlope === undefined) return null;
  if (plan.closed || plan.anchors.length !== 2)
    throw new RangeError('Fit paving between two straight endpoints.');
  if (![startY, endY, crossSlope].every(n => n === undefined || Number.isFinite(n) && Math.abs(n) <= 1e5))
    throw new TypeError('Give finite paving levels and crossSlope.');
  const n = Math.ceil(length / .14), m = 2 * Math.ceil(plan.width / .28);
  const levels = [];
  let depth = .08;
  for (let i = 0; i <= n; i++) {
    let high = -Infinity, low = Infinity;
    for (let j = 0; j <= m; j++) {
      const t = plan.width * (j / m - .5);
      const y = ground(at(length * i / n, t)) - crossSlope * t;
      high = Math.max(high, y);
      low = Math.min(low, y);
    }
    levels.push({high, low});
  }
  let a = startY ?? levels[0].high + .028, b = endY ?? levels[n].high + .028;
  for (const [i, row] of levels.entries()) {
    const f = i / n, deficit = row.high + .01 - (a + f * (b - a));
    if (deficit < 1e-8) continue;
    if (startY === undefined && endY === undefined) { a += deficit; b += deficit; }
    else if (startY === undefined && i < n) a += deficit / (1 - f);
    else if (endY === undefined && i > 0) b += deficit / f;
    else throw new RangeError('The ground obstructs the fixed paving level.');
  }
  const grade = (b - a) / length;
  if (Math.hypot(grade, crossSlope) > .5 + 1e-8 || Math.max(Math.abs(a), Math.abs(b)) > 1e5)
    throw new RangeError('The required paving grade is too steep. Adjust the survey or socket.');
  for (const [i, row] of levels.entries()) depth = Math.max(depth, a + (b - a) * i / n - row.low + .052);
  if (depth > 6) throw new RangeError('The paving would require more than six metres of fill.');
  const y = (s, t) => a + grade * s + crossSlope * t;
  const point = (s, t) => ({...at(s, t), y: y(s, t)});
  const [p, q] = plan.anchors;
  const direction = sign => ({x: sign * (q.x - p.x) / length, y: 0, z: sign * (q.z - p.z) / length});
  plan.connectors = [-1, 1].map(sign => ({
    id: sign < 0 ? 'start' : 'end', position: point(sign < 0 ? 0 : length, 0), direction: direction(sign),
    width: plan.width, paving: {crossSlope: sign * crossSlope}
  }));
  return {point, depth, cut(start, end, left, right) {
    const crown = [y(start, left), y(end, left), y(start, right), y(end, right)];
    const midCrown = [y((start + end) / 2, left), y((start + end) / 2, right)];
    const bed = h => h - depth;
    return {crown, bed: crown.map(bed), midCrown, midBed: midCrown.map(bed),
      topY: y((start + end) / 2, (left + right) / 2)};
  }};
}

function planPaving(site, options) {
  const fixed = pavingDatum(site, options);
  const { plan, length } = site;
  const rows = Math.round(option(options.rows, 3, 1, Math.min(8, Math.floor(plan.width / 0.14))));
  const gap = option(options.gap, 0.014, 0.002, 0.06);
  const target = option(options.slabLength, 0.62, 0.24, 1.4);
  const pitch = (plan.width + gap) / rows;
  Object.assign(plan, { rows, gap, slabLength: target });
  const divisions = Math.max(1, Math.round(length / target)) * 2;
  const stride = length / divisions;
  // Lay out every row against the same half-stations. Simply staggering
  // independent chords would leave conspicuous crescent gaps on curves.
  const grid = {
    ...site,
    at(s, t) {
      if (plan.closed && s >= length) s -= length;
      const i = Math.min(divisions - 1, Math.floor(s / stride)), f = s / stride - i;
      const a = site.at(i * stride, t), b = site.at((i + 1) * stride, t);
      return { x: a.x + f * (b.x - a.x), z: a.z + f * (b.z - a.z) };
    }
  };
  for (let row = 0; row < rows; row++) {
    const left = -plan.width / 2 + row * pitch, right = left + pitch - gap;
    runs(length, target, row & 1, (a, b, whole) => {
      const start = a + (a || plan.closed ? gap / 2 : 0);
      const end = b - (b < length || plan.closed ? gap / 2 : 0);
      const corners = [grid.at(start, left), grid.at(end, left), grid.at(start, right), grid.at(end, right)];
      const center = (a + b) / 2;
      const middle = [grid.at(center, left), grid.at(center, right)];
      const { bed, crown, midBed, midCrown, topY } = fixed
        ? fixed.cut(start, end, left, right) : fitSlab(site, corners, middle);
      block(grid, 'slab', start, end, left, right, bed, crown, 0.011,
        { row, topY, midBed, midCrown, split: whole, midStation: center });
      if (fixed) {
        // Carry travel across the small mortar joints. The rendered slab
        // still has its own gap and bevel, just like ordinary paving.
        const lo = left - (row ? gap / 2 : 0), hi = right + (row < rows - 1 ? gap / 2 : 0);
        const surface = plan.surfaces.at(-1);
        surface.points = [fixed.point(a, lo), fixed.point(b, lo), fixed.point(b, hi), fixed.point(a, hi)];
        surface.below = fixed.depth;
      }
    }, plan.closed);
  }
}

export function buildFlags(kind, points, options = {}, heightAt = () => 0, site) {
  const fitted = (options.startY !== undefined || options.endY !== undefined || options.crossSlope !== undefined);
  const width = option(options.width, 1.65, fitted ? .22 : .45, 6);
  if (fitted && options.width !== undefined && options.width !== width)
    throw new RangeError('Fitted paving needs a width from 0.22 to 6 m.');
  const { anchors, closed, length, at } = preparePath(points, width);
  const plan = { kind, width, length, closed, anchors, seed: Number.isFinite(options.seed) ? options.seed : 1, parts: [] };
  function ground({ x, z }) {
    const y = heightAt(x, z);
    if (!Number.isFinite(y)) throw new TypeError('heightAt(x, z) must return a finite height in metres.');
    return y;
  }
  planPaving({ plan, at, length, ground }, options);
  if (fitted) for (const mesh of site?.meshes ?? []) for (const s of plan.surfaces) {
    if (mesh.lift(s.points, {above: 1.9}) > 0)
      throw new RangeError('A rock intersects the paving or its headroom.');
  }
  return compileStone(plan);
}
