import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4 } from 'three'
import { garden } from '../examples/paving-garden.js'
import { frontage } from '../examples/paving-frontage.js'
import { bankPlants } from '../examples/paving-bank.js'

test('garden batches fit their instance buffers in both courts and at the gate', () => {
  for (const [arcade, gate] of [[false, false], [true, false], [false, true]]) {
    const scene = new Group()
    garden(scene, arcade, gate)
    for (const mesh of scene.children) {
      assert.ok(mesh.count > 0 && mesh.count <= mesh.instanceMatrix.count)
      assert.ok(mesh.count <= mesh.instanceColor.count)
      mesh.computeBoundingSphere()
      assert.ok(Number.isFinite(mesh.boundingSphere.radius))
    }
  }
})

test('the bridge clears the main tram corridor below the contact wires', () => {
  const group = new Group()
  frontage({ group, at: () => 0 }, 'tramJunction')
  const mesh = group.children[0], matrix = new Matrix4()
  let overhead = 0
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix)
    const m = matrix.elements
    if (Math.abs(m[12]) - m[0] / 2 >= 3 || m[13] + m[5] / 2 < .04) continue
    assert.ok(m[13] - m[5] / 2 > 4)
    overhead++
  }
  assert.ok(overhead > 0)
})

test('bramble mesh uses valid indices and fewer canes on low quality', () => {
  function count(quality) {
    const group = new Group()
    bankPlants({group, at: () => 0}, [12, 12], quality)
    const geometry = group.children[0].geometry
    const n = geometry.attributes.position.count
    assert.equal(n, geometry.attributes.color.count)
    assert.ok(geometry.index.array.every(i => i < n))
    return n
  }
  assert.ok(count('high') > count('low'))
})
