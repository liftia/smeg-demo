import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Models } from '../ai/models.ts'
import { readMail } from '../ai/reader.ts'
import { parseMail, type Mail } from './mail.ts'
import { firstVisibleLine, safeReading, validateReading, type MailView, type Reading } from './reading-validator.ts'

export type TriageRow = Reading & { id: number; issue: string | null }

export type Refusal = { id: number; reasons: string[] }

export type TriageOptions = { inbox: string; overrides?: Map<number, unknown> }

type InboxMail = { id: number; mail: Mail; view: MailView }

export function readInbox(inbox: string): InboxMail[] {
  return readdirSync(inbox)
    .map((file) => ({ file, id: Number(/^(\d+)-.*\.eml$/.exec(file)?.[1]) }))
    .filter(({ id }) => Number.isInteger(id) && id > 0)
    .sort((a, b) => a.id - b.id)
    .map(({ file, id }) => {
      const mail = parseMail(readFileSync(join(inbox, file), 'utf8'))
      return { id, mail, view: { from: mail.headers['from'] ?? '', contentType: mail.headers['content-type'] ?? '', body: mail.body } }
    })
}

function header(mail: Mail, name: string): string {
  return (mail.headers[name] ?? '').trim()
}

function ignored(item: InboxMail): Reading {
  return { category: 'ignore', review: false, action: 'Classer sans suite', booking: null, quote: firstVisibleLine(item.view) }
}

export function duplicateOf(item: InboxMail, all: InboxMail[]): number | null {
  const cited = `${header(item.mail, 'references')} ${header(item.mail, 'in-reply-to')}`
  if (cited.trim() === '') return null
  const original = all.find((other) => other.id !== item.id && header(other.mail, 'message-id') !== '' && cited.includes(header(other.mail, 'message-id')))
  return original?.id ?? null
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export async function triageInbox(models: Models, options: TriageOptions): Promise<{ rows: TriageRow[]; refusals: Refusal[] }> {
  const all = readInbox(options.inbox)
  const readings = new Map<number, Reading>()
  const refusals: Refusal[] = []
  const duplicates: [InboxMail, number][] = []
  for (const item of all) {
    if (header(item.mail, 'list-unsubscribe') !== '') {
      readings.set(item.id, ignored(item))
      continue
    }
    const auto = header(item.mail, 'auto-submitted').toLowerCase()
    if (auto !== '' && auto !== 'no') {
      readings.set(item.id, ignored(item))
      continue
    }
    const original = duplicateOf(item, all)
    if (original !== null) {
      duplicates.push([item, original])
      continue
    }
    const raw = options.overrides?.has(item.id)
      ? options.overrides.get(item.id)
      : parseJson(
          await readMail(
            models.fast,
            { from: header(item.mail, 'from'), subject: header(item.mail, 'subject'), date: header(item.mail, 'date'), body: item.mail.body },
            item.id,
          ),
        )
    const verdict = validateReading(raw, item.view)
    if (verdict.ok) {
      readings.set(item.id, verdict.reading)
    } else {
      refusals.push({ id: item.id, reasons: verdict.reasons })
      readings.set(item.id, safeReading(raw, item.view))
    }
  }
  for (const [item, original] of duplicates) {
    const category = readings.get(original)?.category ?? null
    const quote = firstVisibleLine(item.view)
    readings.set(
      item.id,
      category === null
        ? { category: null, review: true, action: 'Transmettre à la gérante', booking: null, quote }
        : { category, review: false, action: 'Classer sans suite', booking: null, quote },
    )
  }
  const rows = all.map(({ id }) => {
    const { category, review, action, booking, quote } = readings.get(id)!
    return { id, category, review, action, booking, quote, issue: null }
  })
  return { rows, refusals }
}

export function formatTriage(rows: TriageRow[]): string {
  return `${JSON.stringify(rows, null, 2)}\n`
}

export function triagePath(inbox: string): string {
  return join(inbox, 'triage.json')
}

export function readTriage(inbox: string): TriageRow[] | null {
  const path = triagePath(inbox)
  if (!existsSync(path)) return null
  const value: unknown = parseJson(readFileSync(path, 'utf8'))
  return Array.isArray(value) ? (value as TriageRow[]) : null
}

export async function triageCommand(models: Models, options: TriageOptions): Promise<{ rows: TriageRow[]; refusals: Refusal[] }> {
  const previous = new Map((readTriage(options.inbox) ?? []).map((row) => [row.id, row.issue ?? null]))
  const result = await triageInbox(models, options)
  const rows = result.rows.map((row) => ({ ...row, issue: previous.get(row.id) ?? null }))
  writeFileSync(triagePath(options.inbox), formatTriage(rows))
  return { rows, refusals: result.refusals }
}
