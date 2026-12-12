import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseMail } from '../src/domain/mail.ts'
import { modelsFromEnv } from '../src/ai/models.ts'
import { officeApp, call } from '../test-utils/app.ts'

type Requests = {
  models: { fast: string | null; strong: string | null; mode: string }
  requests: { id: number; from: string; subject: string; date: string; body: string }[]
}

test('a mail is split into headers, read without case, and a body', () => {
  const mail = parseMail('From: A <a@x.example>\r\nsubject: Bonjour\r\n\r\nLigne 1\r\nLigne 2\r\n')
  assert.equal(mail.headers['from'], 'A <a@x.example>')
  assert.equal(mail.headers['subject'], 'Bonjour')
  assert.equal(mail.body, 'Ligne 1\nLigne 2')
})

test('GET /api/office/requests lists mails 03, 04 and 05 with their headers', async () => {
  const { status, body } = await call<Requests>(officeApp({}), 'GET', '/api/office/requests')
  assert.equal(status, 200)
  assert.deepEqual(body.requests.map((r) => r.id), [3, 4, 5])
  assert.deepEqual(body.requests.map((r) => r.subject), ['Réservation samedi 12', 'Table pour six', 'Très déçu'])
  assert.equal(body.requests[1]?.date, 'Mon, 07 Dec 2026 09:41:00 +0100')
  assert.match(body.requests[1]?.body ?? '', /^Bonjour,\n\nNous voudrions venir à six samedi prochain/)
})

test('the model names come from the environment, replay by default', async () => {
  const { body } = await call<Requests>(officeApp({ FAST_MODEL: 'rapide', STRONG_MODEL: 'fort' }), 'GET', '/api/office/requests')
  assert.deepEqual(body.models, { fast: 'rapide', strong: 'fort', mode: 'replay' })
  const unset = await call<Requests>(officeApp({ FAST_MODEL: '' }), 'GET', '/api/office/requests')
  assert.deepEqual(unset.body.models, { fast: null, strong: null, mode: 'replay' })
})

test('replay answers from the recorded file, and says so when none is recorded', async () => {
  const models = modelsFromEnv({})
  assert.deepEqual(JSON.parse(await models.fast.complete('consigne', 'texte', 'check.fast')), { ok: true })
  await assert.rejects(models.fast.complete('consigne', 'texte', 'inconnu'), /Aucune réponse enregistrée pour inconnu/)
})

test('a mode other than replay or live is refused', async () => {
  const models = modelsFromEnv({ AI_MODE: 'bogus' })
  await assert.rejects(models.strong.complete('consigne', 'texte', 'check.strong'), /Mode bogus inconnu \(replay ou live\)/)
})
