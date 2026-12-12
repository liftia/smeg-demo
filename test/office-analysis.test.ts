import { afterEach, beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.ts'
import { openDb } from '../src/db.ts'
import { officeApp, call } from '../test-utils/app.ts'
import { fakeModels } from '../test-utils/models.ts'

type Field = { key: string; value: string; quote: string; start: number | null; end: number | null }
type Analysis = {
  id: number
  category: string | null
  fields: Field[]
  checks: { key: string; ok: boolean; text: string }[]
  decision: string
  justification: string[]
  reservation: { date: string; service: string; table: number; covers: number; name: string } | null
  alternatives: { date: string; service: string }[]
  models: { fast: string | null; strong: string | null; mode: string }
}
type Requests = { requests: { id: number; body: string }[] }
type Schedule = { days: { date: string; services: { service: string; tables: { number: number; reservation: { name: string } | null }[] }[] }[] }

const D1_FAST = JSON.stringify({
  category: 'reservation',
  fields: [
    { key: 'name', value: 'Claire Vasseur', quote: 'Claire Vasseur' },
    { key: 'covers', value: '4', quote: '4 personnes' },
    { key: 'date', value: 'samedi 12 décembre', quote: 'samedi 12 décembre' },
    { key: 'service', value: 'dinner', quote: '20 h' },
  ],
})

beforeEach(() => {
  mock.method(globalThis, 'fetch', () => {
    throw new Error('aucun appel réseau pendant les tests')
  })
})

afterEach(() => mock.restoreAll())

async function bodyOf(id: number): Promise<string> {
  const { body } = await call<Requests>(officeApp({}), 'GET', '/api/office/requests')
  return body.requests.find((r) => r.id === id)?.body ?? ''
}

test('D1 is a reservation, accepted, and appears on Saturday 12 dinner, table 7', async () => {
  const app = officeApp({ FAST_MODEL: 'rapide', STRONG_MODEL: 'fort' })
  const { status, body } = await call<Analysis>(app, 'POST', '/api/office/requests/3/analyze')
  assert.equal(status, 200)
  assert.equal(body.category, 'reservation')
  assert.equal(body.decision, 'accept')
  assert.equal(body.justification.length, 2)
  assert.deepEqual(body.reservation, { date: '2026-12-12', service: 'dinner', table: 7, covers: 4, name: 'Claire Vasseur' })
  assert.deepEqual(body.models, { fast: 'rapide', strong: 'fort', mode: 'replay' })
  const schedule = await call<Schedule>(app, 'GET', '/api/office/schedule')
  const dinner = schedule.body.days.find((d) => d.date === '2026-12-12')?.services.find((s) => s.service === 'dinner')
  assert.equal(dinner?.tables.find((t) => t.number === 7)?.reservation?.name, 'Claire Vasseur')
})

test('every field of D1 points at its quote in the body', async () => {
  const text = await bodyOf(3)
  const { body } = await call<Analysis>(officeApp({}), 'POST', '/api/office/requests/3/analyze')
  for (const field of body.fields) {
    assert.ok(field.start !== null && field.end !== null, field.key)
    assert.equal(text.slice(field.start, field.end), field.quote)
  }
})

test('analysing D1 twice keeps one reservation', async () => {
  const app = officeApp({})
  await call(app, 'POST', '/api/office/requests/3/analyze')
  const again = await call<Analysis>(app, 'POST', '/api/office/requests/3/analyze')
  assert.equal(again.body.decision, 'accept')
  const schedule = await call<Schedule>(app, 'GET', '/api/office/schedule')
  const names = schedule.body.days.flatMap((d) => d.services.flatMap((s) => s.tables.map((t) => t.reservation?.name)))
  assert.equal(names.filter((n) => n === 'Claire Vasseur').length, 1)
})

test('D2 proposes another service, cites the existing booking, extracts the allergy and dates it from the header', async () => {
  const text = await bodyOf(4)
  const { body } = await call<Analysis>(officeApp({}), 'POST', '/api/office/requests/4/analyze')
  assert.equal(body.category, 'reservation')
  assert.equal(body.decision, 'propose-other-service')
  assert.ok(body.justification.some((line) => line.includes('Comité de direction')))
  const allergy = body.fields.find((f) => f.key === 'allergy')
  assert.equal(allergy?.value, 'arachide')
  assert.equal(text.slice(allergy?.start ?? 0, allergy?.end ?? 0), 'arachides')
  assert.match(body.checks.find((c) => c.key === 'date')?.text ?? '', /samedi 12 décembre/)
  assert.deepEqual(body.alternatives, [
    { date: '2026-12-12', service: 'lunch' },
    { date: '2026-12-11', service: 'dinner' },
  ])
  assert.equal(body.reservation, null)
})

test('D3 is a complaint, left to the manager, without calling system 2', async () => {
  const models = fakeModels({
    '5.fast': JSON.stringify({ category: 'complaint', fields: [{ key: 'name', value: 'Henri Delmas', quote: 'Henri Delmas' }] }),
  })
  const { body } = await call<Analysis>(createApp(openDb('service'), models), 'POST', '/api/office/requests/5/analyze')
  assert.equal(body.category, 'complaint')
  assert.equal(body.decision, 'manager-review')
  assert.equal(body.justification.length, 2)
  assert.deepEqual(models.calls, ['5.fast'])
  const replayed = await call<Analysis>(officeApp({}), 'POST', '/api/office/requests/5/analyze')
  assert.equal(replayed.body.category, 'complaint')
  assert.equal(replayed.body.decision, 'manager-review')
})

test('a quote missing from the body keeps the field without a position', async () => {
  const models = fakeModels({
    '3.fast': JSON.stringify({ category: 'reservation', fields: [{ key: 'name', value: 'Mme Vasseur', quote: 'Madame Vasseur' }] }),
    '3.strong': JSON.stringify({ decision: 'manager-review', justification: ['Champs manquants.', 'À vérifier.'] }),
  })
  const { body } = await call<Analysis>(createApp(openDb('service'), models), 'POST', '/api/office/requests/3/analyze')
  assert.deepEqual(body.fields, [{ key: 'name', value: 'Mme Vasseur', quote: 'Madame Vasseur', start: null, end: null }])
})

test('an unreadable or out-of-list system 1 answer is left to the manager', async () => {
  for (const answer of ['pas du JSON', JSON.stringify({ category: 'banquet', fields: [] })]) {
    const models = fakeModels({ '3.fast': answer })
    const { body } = await call<Analysis>(createApp(openDb('service'), models), 'POST', '/api/office/requests/3/analyze')
    assert.equal(body.category, null)
    assert.equal(body.decision, 'manager-review')
    assert.deepEqual(models.calls, ['3.fast'])
  }
})

test('an unreadable system 2 answer is left to the manager', async () => {
  for (const answer of ['pas du JSON', JSON.stringify({ decision: 'maybe', justification: ['a', 'b'] }), JSON.stringify({ decision: 'accept', justification: ['une seule'] })]) {
    const models = fakeModels({ '3.fast': D1_FAST, '3.strong': answer })
    const { body } = await call<Analysis>(createApp(openDb('service'), models), 'POST', '/api/office/requests/3/analyze')
    assert.equal(body.decision, 'manager-review')
    assert.equal(body.reservation, null)
  }
})

test('accept contradicted by a failed check becomes manager review, and says why', async () => {
  const models = fakeModels({
    '4.fast': JSON.stringify({
      category: 'reservation',
      fields: [
        { key: 'covers', value: '6', quote: 'à six' },
        { key: 'date', value: 'samedi prochain', quote: 'samedi prochain' },
        { key: 'service', value: 'dinner', quote: 'le soir' },
      ],
    }),
    '4.strong': JSON.stringify({ decision: 'accept', justification: ['Tout va bien.', 'Acceptons.'] }),
  })
  const { body } = await call<Analysis>(createApp(openDb('service'), models), 'POST', '/api/office/requests/4/analyze')
  assert.equal(body.decision, 'manager-review')
  assert.match(body.justification[1] ?? '', /Comité de direction/)
  assert.equal(body.reservation, null)
})

test('an unknown request responds 404', async () => {
  for (const id of ['99', 'abc']) {
    const { status, body } = await call<{ error: string }>(officeApp({}), 'POST', `/api/office/requests/${id}/analyze`)
    assert.equal(status, 404)
    assert.equal(body.error, 'Demande inconnue')
  }
})

test('a model failure responds 502 with a sentence', async () => {
  const { status, body } = await call<{ error: string }>(createApp(openDb('service'), fakeModels({})), 'POST', '/api/office/requests/3/analyze')
  assert.equal(status, 502)
  assert.match(body.error, /^Modèle indisponible : /)
})

const SATURDAY_DINNER_FOR_4 = JSON.stringify({
  category: 'reservation',
  fields: [
    { key: 'covers', value: '4', quote: 'Bonjour' },
    { key: 'date', value: 'samedi 12 décembre', quote: 'Bonjour' },
    { key: 'service', value: 'dinner', quote: 'Bonjour' },
  ],
})

test('two acceptances analysed at the same time never share a table', async () => {
  const accept = JSON.stringify({ decision: 'accept', justification: ['Table libre.', 'Acceptons.'] })
  const models = fakeModels({ '3.fast': SATURDAY_DINNER_FOR_4, '4.fast': SATURDAY_DINNER_FOR_4, '3.strong': accept, '4.strong': accept })
  const app = createApp(openDb('service'), models)
  const results = await Promise.all([3, 4].map((id) => call<Analysis>(app, 'POST', `/api/office/requests/${id}/analyze`)))
  assert.deepEqual(results.map((r) => r.body.decision).sort(), ['accept', 'manager-review'])
  const schedule = await call<Schedule>(app, 'GET', '/api/office/schedule')
  const dinner = schedule.body.days.find((d) => d.date === '2026-12-12')?.services.find((s) => s.service === 'dinner')
  assert.ok(dinner?.tables.find((t) => t.number === 7)?.reservation !== null)
})

test('a new analysis that no longer accepts removes the reservation of the request', async () => {
  const answers: Record<string, string> = { '3.fast': D1_FAST, '3.strong': JSON.stringify({ decision: 'accept', justification: ['Oui.', 'Table 7.'] }) }
  const app = createApp(openDb('service'), fakeModels(answers))
  await call(app, 'POST', '/api/office/requests/3/analyze')
  answers['3.strong'] = JSON.stringify({ decision: 'refuse', justification: ['Non.', 'Complet.'] })
  const again = await call<Analysis>(app, 'POST', '/api/office/requests/3/analyze')
  assert.equal(again.body.decision, 'refuse')
  const schedule = await call<Schedule>(app, 'GET', '/api/office/schedule')
  const names = schedule.body.days.flatMap((d) => d.services.flatMap((s) => s.tables.map((t) => t.reservation?.name)))
  assert.ok(!names.includes('Claire Vasseur'))
})

test('accept is refused by the code on a Monday, out of the week, or without a readable date', async () => {
  for (const date of ['lundi 14 décembre', 'jeudi 17 décembre', 'bientôt']) {
    const models = fakeModels({
      '3.fast': JSON.stringify({
        category: 'reservation',
        fields: [
          { key: 'covers', value: '2', quote: 'Bonjour' },
          { key: 'date', value: date, quote: 'Bonjour' },
          { key: 'service', value: 'lunch', quote: 'Bonjour' },
        ],
      }),
      '3.strong': JSON.stringify({ decision: 'accept', justification: ['Oui.', 'Acceptons.'] }),
    })
    const { body } = await call<Analysis>(createApp(openDb('service'), models), 'POST', '/api/office/requests/3/analyze')
    assert.equal(body.decision, 'manager-review', date)
    assert.equal(body.reservation, null, date)
  }
})

test('an error outside the models is an internal error, not a model failure', async (t) => {
  t.mock.method(console, 'error', () => {})
  const db = openDb('service')
  const app = createApp(db, fakeModels({ '3.fast': D1_FAST }))
  db.close()
  const { status, body } = await call<{ error: string }>(app, 'POST', '/api/office/requests/3/analyze')
  assert.equal(status, 500)
  assert.equal(body.error, 'Erreur interne')
})
