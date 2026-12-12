import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Line, Ticket } from '../contract.ts'
import { allStruck, expected } from './ticket.ts'

function ticket(lines: Partial<Line>[]): Ticket {
  return {
    id: 1,
    number: 1,
    table: 1,
    status: 'todo',
    lines: lines.map((line, i) => ({ id: i + 1, dish: 'Soupe', quantity: 1, note: null, ...line })),
  }
}

test('allStruck: no line → false; one unstruck line → false; all struck → true; struck absent → false', () => {
  assert.equal(allStruck(ticket([])), false)
  assert.equal(allStruck(ticket([{ struck: true }, { struck: false }])), false)
  assert.equal(allStruck(ticket([{ struck: true }, { struck: true }])), true)
  assert.equal(allStruck(ticket([{}])), false)
})

test('expected: "remove" when everything is struck, otherwise "advance"', () => {
  assert.equal(expected(ticket([{ struck: true }])), 'remove')
  assert.equal(expected(ticket([{ struck: true }, {}])), 'advance')
})
