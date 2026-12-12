import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openDb } from '../src/db.ts'
import { assessBooking, resolveDate } from '../src/domain/booking-checks.ts'

const SUNDAY_6 = 'Sun, 06 Dec 2026 10:12:00 +0100'
const MONDAY_7 = 'Mon, 07 Dec 2026 09:41:00 +0100'

function check(result: ReturnType<typeof assessBooking>, key: string) {
  const found = result.checks.find((c) => c.key === key)
  assert.ok(found, `contrôle ${key} absent`)
  return found
}

test('a full date is read as written', () => {
  assert.equal(resolveDate('samedi 12 décembre', SUNDAY_6), '2026-12-12')
  assert.equal(resolveDate('mercredi 9 décembre 2026', SUNDAY_6), '2026-12-09')
})

test('« samedi prochain » is the first Saturday after the mail date', () => {
  assert.equal(resolveDate('samedi prochain', MONDAY_7), '2026-12-12')
  assert.equal(resolveDate('Samedi prochain', 'Sat, 12 Dec 2026 08:00:00 +0100'), '2026-12-19')
})

test('« dimanche dernier » is the last Sunday before the mail date', () => {
  assert.equal(resolveDate('Dimanche dernier', MONDAY_7), '2026-12-06')
  assert.equal(resolveDate('dimanche dernier', SUNDAY_6), '2026-11-29')
})

test('a weekday with a day number is read in the mail month', () => {
  assert.equal(resolveDate('jeudi 10', MONDAY_7), '2026-12-10')
})

test('an unreadable date or a missing header resolves to nothing', () => {
  assert.equal(resolveDate('bientôt', MONDAY_7), null)
  assert.equal(resolveDate('samedi prochain', ''), null)
})

test('D1: Saturday 12 dinner for 4 passes every check, on table 7', () => {
  const result = assessBooking(openDb('service'), { date: 'samedi 12 décembre', service: 'dinner', covers: 4, allergies: [] }, SUNDAY_6, 3)
  assert.equal(result.date, '2026-12-12')
  assert.ok(result.checks.every((c) => c.ok), JSON.stringify(result.checks))
  assert.equal(result.table, 7)
})

test('D2: Saturday 12 dinner for 6 has no table, cites the existing booking, proposes Saturday lunch and Friday dinner', () => {
  const result = assessBooking(openDb('service'), { date: 'samedi prochain', service: 'dinner', covers: 6, allergies: ['arachide'] }, MONDAY_7, 4)
  assert.equal(result.date, '2026-12-12')
  assert.equal(check(result, 'table').ok, false)
  assert.match(check(result, 'table').text, /Comité de direction/)
  assert.equal(check(result, 'allergens').ok, true)
  assert.equal(result.table, null)
  assert.deepEqual(result.conflicts.map((b) => b.name), ['Comité de direction'])
  assert.deepEqual(result.alternatives, [
    { date: '2026-12-12', service: 'lunch' },
    { date: '2026-12-11', service: 'dinner' },
  ])
})

test('a Monday is closed and out of the week', () => {
  const result = assessBooking(openDb('service'), { date: 'lundi 14 décembre', service: 'lunch', covers: 2, allergies: [] }, SUNDAY_6, null)
  assert.equal(check(result, 'open').ok, false)
  assert.equal(check(result, 'week').ok, false)
})

test('more than 6 covers gets no table', () => {
  const result = assessBooking(openDb('service'), { date: 'mercredi 9 décembre', service: 'lunch', covers: 7, allergies: [] }, SUNDAY_6, null)
  assert.equal(check(result, 'party-size').ok, false)
  assert.equal(result.table, null)
})

test('an allergen out of the closed list is flagged without blocking', () => {
  const result = assessBooking(openDb('service'), { date: 'mercredi 9 décembre', service: 'lunch', covers: 2, allergies: ['sésame', 'œuf'] }, SUNDAY_6, null)
  const allergens = check(result, 'allergens')
  assert.equal(allergens.ok, false)
  assert.equal(allergens.blocking, false)
  assert.match(allergens.text, /sésame/)
})

test('a missing date, service or covers fails the table check', () => {
  const result = assessBooking(openDb('service'), { date: null, service: null, covers: null, allergies: [] }, SUNDAY_6, null)
  assert.equal(check(result, 'date').ok, false)
  assert.equal(check(result, 'table').ok, false)
  assert.equal(result.alternatives.length, 0)
})

test('a date that does not exist or contradicts its weekday resolves to nothing', () => {
  assert.equal(resolveDate('31 novembre', SUNDAY_6), null)
  assert.equal(resolveDate('samedi 13 décembre', SUNDAY_6), null)
})

test('a weekday with a day number before the mail date is read in the next month', () => {
  assert.equal(resolveDate('samedi 5', 'Mon, 30 Nov 2026 09:00:00 +0100'), '2026-12-05')
})
