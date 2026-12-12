import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bookingText, quoteSpan, senderName } from './inbox.ts'

test('a booking reads as day, service and covers', () => {
  assert.equal(bookingText({ day: 'samedi', service: 'dinner', covers: 4 }), 'samedi soir, 4 couverts')
  assert.equal(bookingText({ day: 'mercredi', service: 'lunch', covers: 1 }), 'mercredi midi, 1 couvert')
  assert.equal(bookingText(null), '')
})

test('the quote is found in the body even when the line breaks differ', () => {
  const body = 'Bonjour,\n\nHier soir l\'écran a classé le 10\navant le 2.'
  assert.deepEqual(quoteSpan(body, "le 10 avant le 2"), { start: 37, end: 53 })
  assert.equal(body.slice(37, 53), 'le 10\navant le 2')
  assert.equal(quoteSpan(body, 'absent'), null)
  assert.equal(quoteSpan(body, '  '), null)
})

test('a quote with regex characters is matched literally', () => {
  assert.deepEqual(quoteSpan('Prix (TTC) : 12 €.', '(TTC)'), { start: 5, end: 10 })
})

test('the sender is shown by name, or by address when there is none', () => {
  assert.equal(senderName('Bruno <chef@fourchette.example>'), 'Bruno')
  assert.equal(senderName('contact@x.example'), 'contact@x.example')
})
