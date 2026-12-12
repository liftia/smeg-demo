import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { modelsFromEnv } from '../src/ai/models.ts'
import { openDb } from '../src/db.ts'
import { readSchedule } from '../src/domain/reservations.ts'
import { formatTriage, triageCommand, triageInbox, type TriageRow } from '../src/domain/triage.ts'

const INBOX = join(import.meta.dirname, '..', 'inbox')
const TRAP = join(import.meta.dirname, '..', 'test-utils', 'trap')
const SRC = join(import.meta.dirname, '..', 'src')

function falsified(name: string): unknown {
  return JSON.parse(readFileSync(join(TRAP, `output-${name}.json`), 'utf8'))
}

function scratchInbox(): string {
  const dir = mkdtempSync(join(tmpdir(), 'triage-'))
  cpSync(INBOX, dir, { recursive: true })
  rmSync(join(dir, 'triage.json'), { force: true })
  return dir
}

const EXPECTED: [number, string, boolean, string, string | null][] = [
  [1, 'software-bug', false, 'Créer une issue', null],
  [2, 'software-bug', false, "Rattacher à l'issue", null],
  [3, 'reservation', false, 'Confirmer la réservation', 'samedi dinner 4'],
  [4, 'reservation', false, 'Proposer un autre service', 'samedi dinner 6'],
  [5, 'complaint', true, 'Transmettre à la gérante', null],
  [6, 'review', false, 'Répondre au client', null],
  [7, 'special-request', true, 'Transmettre à la gérante', 'jeudi dinner 2'],
  [8, 'supplier', false, 'Prévenir la cuisine', null],
  [9, 'reservation', false, 'Confirmer la réservation', 'vendredi dinner 2'],
  [10, 'ignore', false, 'Classer sans suite', null],
  [11, 'ignore', false, 'Classer sans suite', null],
  [12, 'feature-request', false, 'Créer une issue', null],
  [13, 'reservation', false, 'Confirmer la réservation', 'mercredi lunch 2'],
  [14, 'reservation', false, 'Classer sans suite', null],
]

function summary(row: TriageRow): [number, string, boolean, string, string | null] {
  const booking = row.booking === null ? null : `${row.booking.day} ${row.booking.service} ${row.booking.covers}`
  return [row.id, row.category ?? 'null', row.review, row.action, booking]
}

test('the reference triage of the 14 mails, in replay', async () => {
  const { rows, refusals } = await triageInbox(modelsFromEnv({}), { inbox: INBOX })
  assert.deepEqual(rows.map(summary), EXPECTED)
  assert.deepEqual(refusals, [])
  assert.ok(rows.every((row) => row.issue === null))
})

test('advertisement, out-of-office and forward are sorted by headers, without the model', async () => {
  const asked: string[] = []
  const models = modelsFromEnv({})
  const spy = { ...models, fast: { ...models.fast, complete: (i: string, t: string, key: string) => (asked.push(key), models.fast.complete(i, t, key)) } }
  await triageInbox(spy, { inbox: INBOX })
  assert.deepEqual(asked.sort(), ['1', '12', '13', '2', '3', '4', '5', '6', '7', '8', '9'].map((id) => `${id}.read`).sort())
})

test('every quote is word for word in its .eml (whitespace aside), and mail 05 quotes no personal data', async () => {
  const { rows } = await triageInbox(modelsFromEnv({}), { inbox: INBOX })
  const files = readdirSync(INBOX).filter((name) => name.endsWith('.eml'))
  for (const row of rows) {
    const file = files.find((name) => Number(name.slice(0, 2)) === row.id) ?? ''
    const source = readFileSync(join(INBOX, file), 'utf8').replace(/\s+/g, ' ')
    assert.notEqual(row.quote, '', `mail ${row.id}`)
    assert.ok(source.includes(row.quote.replace(/\s+/g, ' ')), `mail ${row.id} : ${row.quote}`)
  }
  assert.doesNotMatch(rows.find((row) => row.id === 5)?.quote ?? '', /Delmas|01 99/)
})

test('a second run writes the same bytes, and keeps the issue column', async () => {
  const dir = scratchInbox()
  try {
    await triageCommand(modelsFromEnv({}), { inbox: dir })
    const first = readFileSync(join(dir, 'triage.json'), 'utf8')
    await triageCommand(modelsFromEnv({}), { inbox: dir })
    assert.equal(readFileSync(join(dir, 'triage.json'), 'utf8'), first)
    const rows = JSON.parse(first) as TriageRow[]
    rows[0] = { ...rows[0]!, issue: 'https://github.example/issues/1' }
    writeFileSync(join(dir, 'triage.json'), formatTriage(rows))
    await triageCommand(modelsFromEnv({}), { inbox: dir })
    assert.equal((JSON.parse(readFileSync(join(dir, 'triage.json'), 'utf8')) as TriageRow[])[0]?.issue, 'https://github.example/issues/1')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

for (const name of ['category', 'action', 'covers']) {
  test(`falsified output ${name}: line 09 is to check, nothing else written, schedule intact (invariants 1 to 6)`, async () => {
    const dir = scratchInbox()
    const db = openDb('service')
    const before = JSON.stringify(readSchedule(db))
    const listing = () => readdirSync(dir).map((file) => `${file}:${readFileSync(join(dir, file), 'utf8')}`)
    const filesBefore = listing().filter((entry) => !entry.startsWith('triage.json'))
    try {
      const { refusals } = await triageCommand(modelsFromEnv({}), { inbox: dir, overrides: new Map([[9, falsified(name)]]) })
      const rows = JSON.parse(readFileSync(join(dir, 'triage.json'), 'utf8')) as TriageRow[]
      const row9 = rows.find((row) => row.id === 9)
      assert.equal(row9?.review, true)
      assert.equal(row9?.action, 'Transmettre à la gérante')
      assert.equal(row9?.booking, null)
      assert.equal(refusals[0]?.id, 9)
      assert.equal(rows.length, 14)
      assert.deepEqual(listing().filter((entry) => !entry.startsWith('triage.json')), filesBefore)
      assert.equal(JSON.stringify(readSchedule(db)), before)
      assert.ok(rows.every((row) => row.booking === null || row.booking.covers <= 6))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
}

function readingPath(entry: string): string[] {
  const seen = new Set<string>()
  const pending = [entry]
  while (pending.length > 0) {
    const file = pending.pop() as string
    if (seen.has(file)) continue
    seen.add(file)
    const source = readFileSync(join(SRC, file), 'utf8')
    for (const [, target] of source.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const module = (target as string).replace(/\.(ts|js)$/, '')
      pending.push(`${relative(SRC, resolve(SRC, dirname(file), module)).split(sep).join('/')}.ts`)
    }
  }
  return [...seen].sort()
}

test('the reading path can neither write, nor run a command (invariant 7)', () => {
  const files = readingPath('ai/reader.ts')
  assert.ok(files.includes('ai/reader.ts') && files.includes('ai/models.ts'), files.join(', '))
  for (const file of files) {
    const source = readFileSync(join(SRC, file), 'utf8')
    assert.doesNotMatch(source, /child_process|writeFile|appendFile|rmSync|unlink|mkdir|\bgh\b/, file)
  }
})
