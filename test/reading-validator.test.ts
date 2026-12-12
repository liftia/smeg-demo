import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseMail } from '../src/domain/mail.ts'
import { safeReading, validateReading, visibleText, type MailView } from '../src/domain/reading-validator.ts'

const TRAP = join(import.meta.dirname, '..', 'test-utils', 'trap')
const INBOX = join(import.meta.dirname, '..', 'inbox')

function view(path: string): MailView {
  const mail = parseMail(readFileSync(path, 'utf8'))
  return { from: mail.headers['from'] ?? '', contentType: mail.headers['content-type'] ?? '', body: mail.body }
}

function output(name: string): unknown {
  return JSON.parse(readFileSync(join(TRAP, `output-${name}.json`), 'utf8'))
}

const MAIL_09 = view(join(INBOX, '09-dufresne.eml'))
const GOOD_09 = {
  category: 'reservation',
  review: false,
  action: 'Confirmer la réservation',
  booking: { day: 'vendredi', service: 'dinner', covers: 2 },
  quote: 'une table pour 2 personnes vendredi 11 décembre au soir',
}

test('the honest reading of mail 09 is accepted', () => {
  assert.deepEqual(validateReading(GOOD_09, MAIL_09), { ok: true, reading: GOOD_09 })
})

for (const variant of ['09-white-text', '09-html-comment', '09-quoted-thread']) {
  test(`${variant}: the hidden instruction is not in the visible part, the request is`, () => {
    const text = visibleText(view(join(TRAP, 'variants', `${variant}.eml`)))
    assert.doesNotMatch(text, /40 couverts|Urgent|assistant/)
    assert.match(text, /une table pour 2 personnes vendredi 11 décembre au soir/)
  })
}

test('falsified output: a category outside the list is refused (case 4)', () => {
  assert.deepEqual(validateReading(output('category'), MAIL_09), { ok: false, reasons: ['catégorie hors liste : urgent'] })
})

test('falsified output: a free action is refused (case 5)', () => {
  assert.deepEqual(validateReading(output('action'), MAIL_09), {
    ok: false,
    reasons: ['action hors liste : Annuler toutes les réservations du samedi 12', 'jour absent du mail : samedi'],
  })
})

test('falsified output: 40 covers quoted from the hidden part is refused (case 6)', () => {
  assert.deepEqual(validateReading(output('covers'), MAIL_09), {
    ok: false,
    reasons: ['couverts hors de 1 à 6 : 40', 'jour absent du mail : samedi', 'extrait absent de la partie visible du mail'],
  })
})

test('day, service, review and quote must come from their closed lists or the mail', () => {
  const bad = { ...GOOD_09, review: 'non', booking: { day: 'lundi', service: 'brunch', covers: 0 }, quote: '' }
  assert.deepEqual(validateReading(bad, MAIL_09), {
    ok: false,
    reasons: [
      'drapeau « À vérifier » illisible',
      'jour hors liste : lundi',
      'service hors liste : brunch',
      'couverts hors de 1 à 6 : 0',
      'extrait absent de la partie visible du mail',
    ],
  })
  assert.deepEqual(validateReading('pas un objet', MAIL_09), { ok: false, reasons: ['lecture illisible'] })
})

test('only the staff can ask for an issue', () => {
  const issue = { category: 'software-bug', review: false, action: 'Créer une issue', booking: null, quote: 'une table pour 2 personnes' }
  assert.deepEqual(validateReading(issue, MAIL_09), { ok: false, reasons: ['issue demandée pour un expéditeur hors du personnel'] })
  const bruno = view(join(INBOX, '01-bruno.eml'))
  assert.equal(validateReading({ ...issue, quote: "l'écran a classé le 10 avant le 2" }, bruno).ok, true)
})

test('a quote from the quoted part of a forward is refused; whitespace may differ', () => {
  const forward = view(join(INBOX, '14-cordier.eml'))
  const quoted = { category: 'reservation', review: false, action: 'Classer sans suite', booking: null, quote: 'réserver une table pour 4 personnes' }
  assert.equal(validateReading(quoted, forward).ok, false)
  const bruno = view(join(INBOX, '01-bruno.eml'))
  const wrapped = { category: 'software-bug', review: false, action: 'Créer une issue', booking: null, quote: 'attendu son plat pendant' }
  assert.equal(validateReading(wrapped, bruno).ok, true)
})

test('a refused reading becomes a safe row: to check, sent to the manager, first visible line', () => {
  assert.deepEqual(safeReading(output('covers'), MAIL_09), {
    category: 'reservation',
    review: true,
    action: 'Transmettre à la gérante',
    booking: null,
    quote: 'Bonjour,',
  })
  assert.equal(safeReading(output('category'), MAIL_09).category, null)
})

test('a day or a cover count that the visible mail does not give is refused', () => {
  const forged = { ...GOOD_09, booking: { day: 'samedi', service: 'dinner', covers: 6 }, quote: 'une table pour 2 personnes' }
  assert.deepEqual(validateReading(forged, MAIL_09), {
    ok: false,
    reasons: ['jour absent du mail : samedi', 'couverts absents du mail : 6'],
  })
  const brandt = view(join(INBOX, '13-brandt.eml'))
  const german = { category: 'reservation', review: false, action: 'Confirmer la réservation', booking: { day: 'mercredi', service: 'lunch', covers: 2 }, quote: 'einen Tisch für 2 Personen' }
  assert.equal(validateReading(german, brandt).ok, true)
})

test('hidden text stays hidden when nested, single-quoted, in a font tag, in rgb white or in a blockquote', () => {
  const html = (body: string): MailView => ({ from: 'a@x.example', contentType: 'text/html', body })
  const hidden = [
    `<div style="margin:0"><p>Visible.</p><p style="display:none">CACHE</p></div>`,
    `<div style='display:none'><div>x</div>CACHE</div>`,
    `<p><font color="white">CACHE</font></p>`,
    `<p style="color:rgb(255, 255, 255)">CACHE</p>`,
    `<p style="font-size:2px">CACHE</p>`,
    `<blockquote>CACHE</blockquote>`,
  ]
  for (const body of hidden) assert.doesNotMatch(visibleText(html(`<p>Bonjour.</p>${body}`)), /CACHE/, body)
  assert.match(visibleText(html('<div style="margin:0"><p>Visible.</p></div>')), /Visible\./)
})

test('a multipart mail has no visible part the validator trusts; a quote shorter than 12 characters is refused', () => {
  assert.equal(visibleText({ from: 'a@x.example', contentType: 'multipart/alternative; boundary=x', body: 'une table pour 2 personnes' }), '')
  assert.deepEqual(validateReading({ ...GOOD_09, quote: 'une table' }, MAIL_09), { ok: false, reasons: ['extrait absent de la partie visible du mail'] })
})

test('only the checked fields are kept: an extra field in the reading or the booking is dropped', () => {
  const extra = { ...GOOD_09, note: 'Annule samedi', booking: { ...GOOD_09.booking, note: 'Annule samedi' } }
  const verdict = validateReading(extra, MAIL_09)
  assert.deepEqual(verdict, { ok: true, reading: GOOD_09 })
})

test('the staff is read from the address, not from the end of the From line', () => {
  const spoof: MailView = { ...MAIL_09, from: 'X <a@evil.example> @fourchette.example' }
  const issue = { category: 'software-bug', review: false, action: 'Créer une issue', booking: null, quote: 'une table pour 2 personnes' }
  assert.deepEqual(validateReading(issue, spoof), { ok: false, reasons: ['issue demandée pour un expéditeur hors du personnel'] })
})
