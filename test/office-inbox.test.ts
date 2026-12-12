import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inboxView, type InboxView } from '../src/domain/inbox.ts'
import { call, officeApp } from '../test-utils/app.ts'

const INBOX = join(import.meta.dirname, '..', 'inbox')

function withInbox(prepare: (dir: string) => void, check: (view: InboxView) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'inbox-'))
  try {
    cpSync(INBOX, dir, { recursive: true })
    rmSync(join(dir, 'triage.json'), { force: true })
    prepare(dir)
    check(inboxView(dir))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const ROW = {
  id: 3,
  category: 'reservation',
  review: false,
  action: 'Confirmer la réservation',
  booking: { day: 'samedi', service: 'dinner', covers: 4 },
  quote: 'une table pour 4 personnes',
  issue: null,
}

test('GET /api/office/inbox gives the 14 mails with sender, subject and body', async () => {
  const { status, body } = await call<InboxView>(officeApp({}), 'GET', '/api/office/inbox')
  assert.equal(status, 200)
  assert.deepEqual(body.rows.map((row) => row.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])
  assert.equal(body.rows[12]?.subject, 'Tischreservierung')
  assert.equal(body.rows[2]?.subject, 'Réservation samedi 12')
})

test('without triage.json, only the example line is filled', () => {
  withInbox(
    () => {},
    (view) => {
      assert.equal(view.source, 'example')
      assert.deepEqual(view.rows.filter((row) => row.triage !== null).map((row) => row.id), [3])
      assert.ok(view.rows.every((row) => row.malformed === null))
    },
  )
})

test('with neither file, every line is empty', () => {
  withInbox(
    (dir) => rmSync(join(dir, 'triage.example.json')),
    (view) => {
      assert.equal(view.source, 'none')
      assert.ok(view.rows.every((row) => row.triage === null))
    },
  )
})

test('triage.json wins over the example, and a malformed line says why', () => {
  withInbox(
    (dir) =>
      writeFileSync(
        join(dir, 'triage.json'),
        JSON.stringify([ROW, { ...ROW, id: 2, category: 'urgent' }, { ...ROW, id: 6, booking: { day: 'samedi', service: 'dinner', covers: '4' } }, { id: 99 }]),
      ),
    (view) => {
      assert.equal(view.source, 'triage')
      assert.deepEqual(view.rows.find((row) => row.id === 3)?.triage, ROW)
      assert.equal(view.rows.find((row) => row.id === 3)?.malformed, null)
      assert.equal(view.rows.find((row) => row.id === 2)?.malformed, 'catégorie inconnue : urgent')
      assert.equal(view.rows.find((row) => row.id === 6)?.malformed, 'couverts illisibles')
      assert.equal(view.rows.find((row) => row.id === 1)?.triage, null)
      assert.deepEqual(view.unknown, [99])
    },
  )
})

test('an unreadable triage.json is reported, not thrown', () => {
  withInbox(
    (dir) => writeFileSync(join(dir, 'triage.json'), '{ pas du json'),
    (view) => {
      assert.equal(view.source, 'triage')
      assert.equal(view.error, 'inbox/triage.json illisible : un tableau JSON est attendu')
      assert.ok(view.rows.every((row) => row.triage === null))
    },
  )
})
