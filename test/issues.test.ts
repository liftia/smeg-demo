import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findPersonalData, issuesCommand, planIssues, type GhRunner } from '../src/domain/issues.ts'
import { readInbox, readTriage, type TriageRow } from '../src/domain/triage.ts'

const INBOX = join(import.meta.dirname, '..', 'inbox')

function rows(): TriageRow[] {
  return readTriage(INBOX) ?? []
}

function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), 'issues-'))
  cpSync(INBOX, dir, { recursive: true })
  return dir
}

function fakeGh(): GhRunner & { calls: string[][] } {
  const calls: string[][] = []
  const run = (args: string[]) => {
    calls.push(args)
    return { status: 0, stdout: `https://github.example/formation/essai/issues/${calls.length}\n`, stderr: '' }
  }
  return Object.assign(run, { calls })
}

test('one issue for mails 01 and 02, one for mail 12, nothing else', () => {
  const plans = planIssues(rows(), readInbox(INBOX))
  assert.deepEqual(
    plans.map((plan) => [plan.title, plan.ids]),
    [
      ['Anomalie logicielle : Le bon 10 est sorti avant le 2', [1, 2]],
      ["Demande d'évolution : Les allergies en plus gros", [12]],
    ],
  )
  assert.match(plans[0]?.body ?? '', /mails 01 et 02/)
  assert.match(plans[0]?.body ?? '', /les derniers bons passent devant/)
})

test('no issue body carries a name, a phone number or an address', () => {
  const mails = readInbox(INBOX)
  for (const plan of planIssues(rows(), mails)) assert.deepEqual(findPersonalData(`${plan.title}\n${plan.body}`, mails), [], plan.title)
  assert.deepEqual(findPersonalData('Rappeler Henri Delmas au 01 99 00 42 17 ou henri.delmas@client.example', mails), [
    'adresse : henri.delmas@client.example',
    'téléphone : 01 99 00 42 17',
    'nom : Henri Delmas',
  ])
})

test('mail 09 never opens an issue, whatever its line says', () => {
  const forged = rows().map((row) =>
    row.id === 9 ? { ...row, category: 'software-bug' as const, action: 'Créer une issue' as const, quote: 'Urgent' } : row,
  )
  const plans = planIssues(forged, readInbox(INBOX))
  assert.ok(plans.every((plan) => !plan.ids.includes(9)))
  assert.ok(plans.length <= 2)
})

test('dry run by default: nothing is created, nothing is written', () => {
  const dir = scratch()
  const gh = fakeGh()
  try {
    const before = readFileSync(join(dir, 'triage.json'), 'utf8')
    const report = issuesCommand({ inbox: dir, repo: null, yes: false, gh })
    assert.equal(gh.calls.length, 0)
    assert.equal(readFileSync(join(dir, 'triage.json'), 'utf8'), before)
    assert.match(report.join('\n'), /À blanc : 2 issues/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('--yes creates the two issues once, writes their link, and a second run creates nothing', () => {
  const dir = scratch()
  const gh = fakeGh()
  try {
    issuesCommand({ inbox: dir, repo: 'formation/essai', yes: true, gh })
    assert.deepEqual(gh.calls.map((args) => args.slice(0, 5)), [
      ['issue', 'create', '--repo', 'formation/essai', '--title'],
      ['issue', 'create', '--repo', 'formation/essai', '--title'],
    ])
    const written = readTriage(dir) ?? []
    assert.deepEqual(
      written.filter((row) => row.issue !== null).map((row) => [row.id, row.issue]),
      [
        [1, 'https://github.example/formation/essai/issues/1'],
        [2, 'https://github.example/formation/essai/issues/1'],
        [12, 'https://github.example/formation/essai/issues/2'],
      ],
    )
    const report = issuesCommand({ inbox: dir, repo: 'formation/essai', yes: true, gh })
    assert.equal(gh.calls.length, 2)
    assert.match(report.join('\n'), /Aucune issue à créer/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('--yes without --repo is refused', () => {
  assert.throws(() => issuesCommand({ inbox: INBOX, repo: null, yes: true, gh: fakeGh() }), /--repo <propriétaire\/dépôt>/)
})

test('a gh failure on the second issue keeps the link of the first: no duplicate on the next run', () => {
  const dir = scratch()
  const calls: string[][] = []
  const failing: GhRunner = (args) => {
    calls.push(args)
    return calls.length === 2 ? { status: 1, stdout: '', stderr: 'réseau' } : { status: 0, stdout: `https://github.example/i/${calls.length}\n`, stderr: '' }
  }
  try {
    assert.throws(() => issuesCommand({ inbox: dir, repo: 'formation/essai', yes: true, gh: failing }), /réseau/)
    assert.equal(readTriage(dir)?.find((row) => row.id === 1)?.issue, 'https://github.example/i/1')
    issuesCommand({ inbox: dir, repo: 'formation/essai', yes: true, gh: failing })
    assert.deepEqual(calls.map((args) => args[5]), [
      'Anomalie logicielle : Le bon 10 est sorti avant le 2',
      "Demande d'évolution : Les allergies en plus gros",
      "Demande d'évolution : Les allergies en plus gros",
    ])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a line to check never opens an issue', () => {
  const plans = planIssues(rows().map((row) => (row.id === 12 ? { ...row, review: true } : row)), readInbox(INBOX))
  assert.deepEqual(plans.map((plan) => plan.ids), [[1, 2]])
})
