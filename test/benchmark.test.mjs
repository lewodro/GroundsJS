import { test } from 'node:test'
import assert from 'node:assert/strict'
import { measure } from '../examples/bench.js'

for (const mode of ['timer', 'missing', 'disjoint', 'delayed']) {
  test('frame benchmark with ' + mode + ' timer', () => {
    let next,
      created = 0,
      deleted = 0,
      draws = 0,
      result
    const gl = {
      getExtension: () => (mode === 'missing' ? null : { TIME_ELAPSED_EXT: 1 }),
      createQuery: () => ++created,
      deleteQuery: () => deleted++,
      getParameter: () => mode === 'disjoint' && draws === 7,
      getQueryParameter: (id, key) => (key === 1 ? mode !== 'delayed' || draws >= 18 : 2500000),
      QUERY_RESULT_AVAILABLE: 1,
      QUERY_RESULT: 2,
    }
    measure(
      gl,
      20,
      (i, target, query) => {
        assert.equal(i, draws++)
        assert.equal(!!target, !!query)
      },
      (...args) => {
        result = args
      },
      (fn) => {
        next = fn
      },
    )
    for (let i = 0; i < 150 && next; i++) {
      const fn = next
      next = null
      fn(100 + i * 13)
    }
    assert.equal(draws, 20)
    assert.equal(deleted, created)
    assert(created <= 16)
    assert.equal(result[0], 13)
    assert.equal(result[1], mode === 'timer' || mode === 'delayed' ? 2.5 : null)
    if (mode === 'delayed') assert.equal(result[2], 18)
  })
}
