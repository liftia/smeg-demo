import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CATEGORY_LABELS, DECISION_LABELS, dayLabel, fieldText, segments } from './office.ts'

test('without a position the body is one plain segment', () => {
  assert.deepEqual(segments('Bonjour', null), [{ text: 'Bonjour', marked: false }])
})

test('the quoted passage is cut out as the marked segment', () => {
  assert.deepEqual(segments('à six samedi prochain, le soir', { start: 6, end: 21 }), [
    { text: 'à six ', marked: false },
    { text: 'samedi prochain', marked: true },
    { text: ', le soir', marked: false },
  ])
})

test('a position outside the body marks nothing', () => {
  assert.deepEqual(segments('court', { start: 3, end: 40 }), [{ text: 'court', marked: false }])
})

test('every category and decision of the API has a French label', () => {
  assert.equal(Object.keys(CATEGORY_LABELS).length, 8)
  assert.equal(CATEGORY_LABELS['complaint'], 'Réclamation')
  assert.equal(DECISION_LABELS['propose-other-service'], 'Proposer un autre service')
  assert.equal(DECISION_LABELS['manager-review'], 'À vérifier par la gérante')
})

test('a service field reads in French, the others as extracted', () => {
  assert.equal(fieldText({ key: 'service', value: 'dinner' }), 'soir')
  assert.equal(fieldText({ key: 'covers', value: '6' }), '6')
})

test('a day of the week reads in French', () => {
  assert.equal(dayLabel('2026-12-12'), 'samedi 12')
})
