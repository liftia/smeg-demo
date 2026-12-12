import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkModels } from '../src/ai/check.ts'
import { modelsFromEnv } from '../src/ai/models.ts'
import { fakeModels } from '../test-utils/models.ts'

test('replay with both names gives two OK lines', async () => {
  const result = await checkModels(modelsFromEnv({ FAST_MODEL: 'rapide', STRONG_MODEL: 'fort' }))
  assert.equal(result.ok, true)
  assert.deepEqual(result.lines, ['OK  FAST_MODEL    rapide  (rejeu)', 'OK  STRONG_MODEL  fort  (rejeu)'])
})

test('a missing name is KO, even in replay', async () => {
  const result = await checkModels(modelsFromEnv({ FAST_MODEL: 'rapide' }))
  assert.equal(result.ok, false)
  assert.equal(result.lines[1], 'KO  STRONG_MODEL  non défini dans .env')
})

test('an unknown mode is KO with its reason', async () => {
  const result = await checkModels(modelsFromEnv({ AI_MODE: 'bogus', FAST_MODEL: 'rapide', STRONG_MODEL: 'fort' }))
  assert.equal(result.ok, false)
  assert.equal(result.lines[0], 'KO  FAST_MODEL    Mode bogus inconnu (replay ou live)')
})

test('an answer that is not JSON is KO', async () => {
  const result = await checkModels(fakeModels({ 'check.fast': '{ "ok": true }', 'check.strong': 'bonjour' }))
  assert.deepEqual(result.lines, ['OK  FAST_MODEL    rapide  (rejeu)', 'KO  STRONG_MODEL  réponse illisible : bonjour'])
})
