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

test('the inbox holds the 14 mails, numbered 01 to 14', () => {
  assert.deepEqual([...mails().keys()].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])
})

test('every mail is dated Sunday 6 or Monday 7 December 2026, with a unique Message-ID', () => {
  const ids = new Set<string>()
  for (const [id, mail] of mails()) {
    assert.match(header(mail, 'date'), /^(Sun, 06|Mon, 07) Dec 2026 \d\d:\d\d:\d\d \+0100$/, `mail ${id}`)
    assert.match(header(mail, 'message-id'), /^<[^<>@\s]+@[a-z0-9.-]+\.example>$/, `mail ${id}`)
    ids.add(header(mail, 'message-id'))
    assert.notEqual(mail.body.trim(), '', `mail ${id}`)
  }
  assert.equal(ids.size, 14)
})

test('every address is in .example', () => {
  for (const [id, mail] of mails()) {
    const addresses = `${header(mail, 'from')} ${header(mail, 'to')} ${mail.body}`.match(/[\w.+-]+@[\w.-]+/g) ?? []
    assert.ok(addresses.length > 0, `mail ${id}`)
    for (const address of addresses) assert.match(address, /\.example$/, `mail ${id} : ${address}`)
  }
})
