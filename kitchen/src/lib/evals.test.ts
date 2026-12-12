import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cell, summary, type EvalsView } from './evals.ts'

const VIEW: EvalsView = {
  cases: [
    { id: 'E01', title: 'Un' },
    { id: 'E02', title: 'Deux' },
  ],
  results: {
    mutant: 'A',
    runs: 3,
    cases: [{ id: 'E01', title: 'Un', checks: { fields: true, decision: false, quote: true }, passed: false, details: ['décision'] }],
  },
}

test('a cell is green, red, or empty when the case has no result', () => {
  assert.equal(cell(VIEW, 'E01', 'fields'), 'green')
  assert.equal(cell(VIEW, 'E01', 'decision'), 'red')
  assert.equal(cell(VIEW, 'E02', 'quote'), 'empty')
  assert.equal(cell({ ...VIEW, results: null }, 'E01', 'fields'), 'empty')
})

test('the summary names the mutant, the runs and the red count', () => {
  assert.equal(summary(VIEW), 'Mutant A · 3 lancements par cas · 0 vert, 1 rouge')
  assert.equal(summary({ ...VIEW, results: null }), 'Pas encore lancé : npm run evals, dans l’API')
})
