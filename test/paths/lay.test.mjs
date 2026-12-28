import test from 'node:test'
import assert from 'node:assert/strict'
import { MeshStandardMaterial, Raycaster, Vector3 } from 'three'
import { buildPath, layRoad } from '../../src/index.js'
import { createWalkSurface } from './kit.mjs'

const material = new MeshStandardMaterial(), slope = (x, z) => 0.04 * x + 0.01 * z
const cases = { road: [[[-6, 0], [0, 0.8], [6, 0]], slope], roadJunction: [[[-6, 0], [6, 0]]], roundabout: [[[0, 0], [9, 0]]] }
for (const [kind, [points, ground]] of Object.entries(cases)) test(`Stones cover the carriageway of a ${kind} at walking height`, () => {
  const path = buildPath(kind, points, {}, ground), walk = createWalkSurface(ground ?? (() => 0)); walk.add('path', path.plan)
  const stones = layRoad(path, { material }), v = new Vector3()
  assert.ok(stones.count > 500)
  for (const s of stones.stones) { v.setFromMatrixPosition(s.matrix); const hit = walk.sample(v.x, v.z); assert.equal(hit.role, 'carriageway'); assert.ok(Math.abs(hit.floorY - v.y) < 0.012) }
  // The bed now lies below the stones everywhere.
  path.group.updateMatrixWorld(true); stones.group.visible = false
  const s = stones.stones[200].matrix, ray = new Raycaster(v.setFromMatrixPosition(s).clone().setY(v.y + 1), new Vector3(0, -1, 0)), bed = ray.intersectObjects(path.group.children.filter(m => m.isMesh))[0]
  assert.ok(v.y - bed.point.y > 0.01 && v.y - bed.point.y < 0.04)
})
test('Paths without a carriageway are refused', () => assert.throws(() => layRoad(buildPath('drain', [[0, 0], [4, 0]])), /carriageway/))
