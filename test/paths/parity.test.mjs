import test from 'node:test'
import assert from 'node:assert/strict'
import { buildStructure } from 'konstruktjs'
import { buildPath, pathKinds } from '../../src/index.js'

// The kinds that moved here keep their shape. Delete a case once its look is meant to change.
const line = [{ x: -7, z: 0 }, { x: 7, z: 0 }], bend = [{ x: -8, z: 0 }, { x: 0, z: 1 }, { x: 8, z: 4 }], slope = (x, z) => 0.03 * x + 0.02 * Math.sin(z), ground = { heightAt: () => 0 }
export const CASES = {
  road: [[bend, {}, slope], [bend, { profile: 'country' }, slope], [bend, { profile: 'path', detail: 'low' }, slope], [line, { sidewalk: 'both', sidewalkPattern: 'slabs' }, slope]],
  roadJunction: [[line, {}, ground], [line, { arms: 4 }, ground], [line, { branchProfile: 'country', detail: 'low' }, ground]],
  roundabout: [[line, {}, ground]], driveway: [[line, {}, slope]],
  drain: [[line, {}, slope], [line, { cover: 'gravel' }, slope], [line, { cover: 'slot' }, slope]],
  plaza: [[line, {}, ground], [line, { pattern: 'medallion' }, ground], [line, { shape: 'parterre' }, ground]].map(c => [[{ x: -3, z: 0 }, { x: 3, z: 0 }], ...c.slice(1)]),
  paving: [[bend, {}, slope], [line, { startY: 0.5, crossSlope: 0.01 }, slope]], stepping: [[bend, { seed: 4 }, slope]], edging: [[bend, {}, slope]],
  stonePath: ['flags', 'coursed', 'cobbles', 'earth'].map(profile => [bend, { profile }, slope])
}
test('Every path kind has a case', () => assert.deepEqual(Object.keys(CASES).sort(), [...pathKinds].sort()))
for (const [kind, list] of Object.entries(CASES)) list.forEach(([points, options, terrain], i) => test(`${kind} ${i + 1} equals the original`, () => {
  const a = buildStructure(kind, points, options, terrain), b = buildPath(kind, points, options, terrain)
  if (kind === 'stonePath') for (const key of ['wallWidth', 'wallHeight', 'walls', 'waterDepth']) delete a.plan.stonePath[key]
  assert.deepEqual(b.stats, a.stats); assert.deepEqual(JSON.parse(JSON.stringify(b.plan)), JSON.parse(JSON.stringify(a.plan)))
  a.group.children.forEach((m, j) => { for (const name in m.geometry.attributes) assert.deepEqual(b.group.children[j].geometry.attributes[name].array, m.geometry.attributes[name].array, name); assert.deepEqual(b.group.children[j].geometry.index?.array, m.geometry.index?.array) })
}))
