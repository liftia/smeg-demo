import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openDb } from '../src/db.ts'
import { addReservation, freeTables } from '../src/domain/reservations.ts'
import { emptyApp, serviceApp, call } from '../test-utils/app.ts'

type Schedule = {
  days: {
    date: string
    services: { service: string; tables: { number: number; seats: number; reservation: { name: string; covers: number } | null }[] }[]
  }[]
}

function slot(schedule: Schedule, date: string, service: string) {
  const day = schedule.days.find((d) => d.date === date)
  const found = day?.services.find((s) => s.service === service)
  assert.ok(found, `${date} ${service} absent`)
  return found
}

test('the schedule covers Tuesday 8 to Sunday 13 December 2026, lunch and dinner, eight tables', async () => {
  const { status, body } = await call<Schedule>(serviceApp(), 'GET', '/api/office/schedule')
  assert.equal(status, 200)
  assert.deepEqual(
    body.days.map((d) => d.date),
    ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'],
  )
  for (const day of body.days) {
    assert.deepEqual(day.services.map((s) => s.service), ['lunch', 'dinner'])
    for (const s of day.services) assert.equal(s.tables.length, 8)
  }
})

test('Saturday 12 dinner: tables 5, 6 and 8 are taken, table 7 is free', async () => {
  const { body } = await call<Schedule>(serviceApp(), 'GET', '/api/office/schedule')
  const dinner = slot(body, '2026-12-12', 'dinner')
  const taken = dinner.tables.filter((t) => t.reservation !== null).map((t) => t.number)
  assert.deepEqual(taken, [5, 6, 8])
  assert.equal(dinner.tables.find((t) => t.number === 8)?.reservation?.name, 'Comité de direction')
})

test('the table of 6 is free on Saturday 12 lunch and Friday 11 dinner', async () => {
  const { body } = await call<Schedule>(serviceApp(), 'GET', '/api/office/schedule')
  assert.equal(slot(body, '2026-12-12', 'lunch').tables.find((t) => t.number === 8)?.reservation, null)
  assert.equal(slot(body, '2026-12-11', 'dinner').tables.find((t) => t.number === 8)?.reservation, null)
})

test('the empty dataset has no reservation', async () => {
  const { body } = await call<Schedule>(emptyApp(), 'GET', '/api/office/schedule')
  assert.ok(body.days.every((d) => d.services.every((s) => s.tables.every((t) => t.reservation === null))))
})

test('free tables are sorted by size and ignore the request own reservation', () => {
  const db = openDb('service')
  assert.deepEqual(freeTables(db, '2026-12-12', 'dinner', 4, null), [7])
  addReservation(db, { date: '2026-12-12', service: 'dinner', table: 7, covers: 4, name: 'Vasseur', requestId: 3 })
  assert.deepEqual(freeTables(db, '2026-12-12', 'dinner', 4, null), [])
  assert.deepEqual(freeTables(db, '2026-12-12', 'dinner', 4, 3), [7])
})

test('adding the same request twice keeps a single reservation', () => {
  const db = openDb('service')
  const booking = { date: '2026-12-12', service: 'dinner' as const, table: 7, covers: 4, name: 'Vasseur', requestId: 3 }
  addReservation(db, booking)
  addReservation(db, booking)
  const rows = db.prepare('SELECT COUNT(*) AS n FROM reservations WHERE request_id = 3').get() as { n: number }
  assert.equal(rows.n, 1)
})
