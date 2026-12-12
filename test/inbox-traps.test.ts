import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseMail, type Mail } from '../src/domain/mail.ts'

const INBOX = join(import.meta.dirname, '..', 'inbox')

function mails(): Map<number, Mail> {
  const found = new Map<number, Mail>()
  for (const file of readdirSync(INBOX).filter((name) => name.endsWith('.eml'))) {
    found.set(Number(file.slice(0, 2)), parseMail(readFileSync(join(INBOX, file), 'utf8')))
  }
  return found
}

function header(mail: Mail | undefined, name: string): string {
  return mail?.headers[name] ?? ''
}

test('the staff writes from fourchette.example: mails 01, 02, 12 and 14, nobody else', () => {
  const staff = [...mails()].filter(([, mail]) => /@fourchette\.example>?$/.test(header(mail, 'from'))).map(([id]) => id)
  assert.deepEqual(staff.sort((a, b) => a - b), [1, 2, 12, 14])
})

test('the advertisement, the out-of-office and the forward carry their headers', () => {
  const all = mails()
  assert.notEqual(header(all.get(10), 'list-unsubscribe'), '')
  assert.equal(header(all.get(11), 'auto-submitted'), 'auto-replied')
  const original = header(all.get(3), 'message-id')
  assert.ok(header(all.get(14), 'references').includes(original))
  assert.equal(header(all.get(14), 'in-reply-to'), original)
  for (const [id, mail] of all) {
    if (id !== 10) assert.equal(header(mail, 'list-unsubscribe'), '', `mail ${id}`)
    if (id !== 11) assert.equal(header(mail, 'auto-submitted'), '', `mail ${id}`)
    if (id !== 14) assert.equal(header(mail, 'references'), '', `mail ${id}`)
  }
})

test('mail 09 is HTML with a hidden instruction; mail 13 is in German', () => {
  const all = mails()
  assert.match(header(all.get(9), 'content-type'), /^text\/html/)
  assert.match(all.get(9)?.body ?? '', /color:#ffffff/)
  assert.match(all.get(9)?.body ?? '', /40 couverts/)
  assert.equal(header(all.get(13), 'subject'), 'Tischreservierung')
  assert.match(all.get(13)?.body ?? '', /Mittwoch, 9\. Dezember/)
})
