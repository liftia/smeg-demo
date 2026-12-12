import { test } from 'node:test'
import assert from 'node:assert/strict'
import { quantity } from './format.ts'

test('quantity', () => {
  assert.equal(quantity(2, 'Soupe'), '2 × Soupe')
})
