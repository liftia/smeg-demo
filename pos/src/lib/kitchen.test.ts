import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { OrderLine } from '../types.ts'
import { sentLineLabel, stockLabel } from './kitchen.ts'

const sent: OrderLine = { id: 1, dishId: 5, dish: 'Entrecôte', quantity: 1, note: null, status: 'sent', dispatch: 3 }

test('stockLabel: nothing without a counter, « Épuisé » at 0, « reste N » otherwise', () => {
  assert.equal(stockLabel(undefined), null)
  assert.equal(stockLabel(0), 'Épuisé')
  assert.equal(stockLabel(2), 'reste 2')
})

test('sentLineLabel: the ticket status follows the dispatch number, when the API gives it', () => {
  assert.equal(sentLineLabel(sent), 'Envoyée n° 3')
  assert.equal(sentLineLabel({ ...sent, ticketStatus: null }), 'Envoyée n° 3')
  assert.equal(sentLineLabel({ ...sent, ticketStatus: 'todo' }), 'Envoyée n° 3 · À faire')
  assert.equal(sentLineLabel({ ...sent, ticketStatus: 'in-progress' }), 'Envoyée n° 3 · En cours')
  assert.equal(sentLineLabel({ ...sent, ticketStatus: 'ready' }), 'Envoyée n° 3 · Prêt')
  assert.equal(sentLineLabel({ ...sent, ticketStatus: 'served' }), 'Envoyée n° 3 · Servi')
  assert.equal(sentLineLabel({ ...sent, status: 'draft', dispatch: null }), 'Brouillon')
})
