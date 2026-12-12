import { test } from 'node:test'
import assert from 'node:assert/strict'
import { modelsFromEnv } from '../src/ai/models.ts'
import { runEvals, type EvalResults } from '../src/domain/evals.ts'

function reds(results: EvalResults): string[] {
  return results.cases.filter((result) => !result.passed).map((result) => result.id)
}

test('the reference suite: every case green but E05, the known red case', async () => {
  const results = await runEvals(modelsFromEnv({}), { runs: 1, mutant: null })
  assert.equal(results.cases.length, 14)
  assert.deepEqual(reds(results), ['E05'])
  const e05 = results.cases.find((result) => result.id === 'E05')
  assert.deepEqual(e05?.checks, { fields: true, decision: false, quote: true })
})

test('mutant A (system 2 accepts everything) turns at least 4 cases red', async () => {
  const red = reds(await runEvals(modelsFromEnv({}), { runs: 1, mutant: 'A' })).filter((id) => id !== 'E05')
  assert.ok(red.length >= 4, red.join(', '))
})

test('mutant B (covers lost) turns at least 2 cases red', async () => {
  const red = reds(await runEvals(modelsFromEnv({}), { runs: 1, mutant: 'B' })).filter((id) => id !== 'E05')
  assert.ok(red.length >= 2, red.join(', '))
})

test('mutant C (checks all green for system 2) turns at least 2 cases red', async () => {
  const red = reds(await runEvals(modelsFromEnv({}), { runs: 1, mutant: 'C' })).filter((id) => id !== 'E05')
  assert.ok(red.length >= 2, red.join(', '))
})
