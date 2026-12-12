import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { modelsFromEnv, type Models } from '../src/ai/models.ts'
import { CASES_DIR, evalsView, loadCases, runEvals, type EvalResults } from '../src/domain/evals.ts'
import { call, officeApp } from '../test-utils/app.ts'

function reds(results: EvalResults): string[] {
  return results.cases.filter((result) => !result.passed).map((result) => result.id)
}

test('E05 is the known red case; on E01 to E05, each mutant turns at least one more case red', async () => {
  const five = loadCases(CASES_DIR).filter((item) => ['E01', 'E02', 'E03', 'E04', 'E05'].includes(item.id))
  assert.deepEqual(reds(await runEvals(modelsFromEnv({}), { runs: 1, mutant: null, cases: five })), ['E05'])
  for (const mutant of ['A', 'B', 'C'] as const) {
    const red = reds(await runEvals(modelsFromEnv({}), { runs: 1, mutant, cases: five })).filter((id) => id !== 'E05')
    assert.ok(red.length >= 1, `mutant ${mutant}`)
  }
})

test('a case passes only if it passes on every run', async () => {
  const base = modelsFromEnv({})
  let round = 0
  const flaky: Models = {
    ...base,
    strong: {
      ...base.strong,
      complete: async (instructions, input, key) => {
        round += 1
        return round === 2 ? '{ "decision": "refuse", "justification": ["a", "b"] }' : base.strong.complete(instructions, input, key)
      },
    },
  }
  const e01 = loadCases(CASES_DIR).filter((item) => item.id === 'E01')
  const results = await runEvals(flaky, { runs: 3, mutant: null, cases: e01 })
  assert.equal(results.runs, 3)
  assert.equal(results.cases[0]?.passed, false)
  assert.equal(results.cases[0]?.checks.decision, false)
})

test('without results, the view lists the cases with empty checks', () => {
  const dir = mkdtempSync(join(tmpdir(), 'evals-'))
  try {
    writeFileSync(join(dir, 'E01.json'), JSON.stringify({ id: 'E01', title: 'Un cas', mail: { inbox: 3 }, expected: { decision: 'accept', fields: {} } }))
    const view = evalsView(dir, join(dir, 'results.json'))
    assert.deepEqual(view, { cases: [{ id: 'E01', title: 'Un cas' }], results: null })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('GET /api/office/evals lists the cases', async () => {
  const { status, body } = await call<{ cases: { id: string }[] }>(officeApp({}), 'GET', '/api/office/evals')
  assert.equal(status, 200)
  assert.ok(body.cases.length >= 5)
  assert.equal(body.cases[0]?.id, 'E01')
})
