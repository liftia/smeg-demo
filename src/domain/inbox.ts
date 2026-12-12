import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CATEGORIES, INBOX, listRequests } from './requests.ts'

export type InboxRowTriage = {
  id: number
  category: string | null
  review: boolean
  action: string
  booking: { day: string; service: string; covers: number } | null
  quote: string
  issue: string | null
}

export type InboxRow = {
  id: number
  from: string
  subject: string
  date: string
  body: string
  triage: InboxRowTriage | null
  malformed: string | null
}

export type InboxView = { source: 'triage' | 'example' | 'none'; error: string | null; rows: InboxRow[]; unknown: number[] }

function malformation(value: Record<string, unknown>): string | null {
  const { category, review, action, booking, quote, issue } = value
  if (category !== null && !(CATEGORIES as readonly unknown[]).includes(category)) return `catégorie inconnue : ${String(category)}`
  if (category === null && review !== true) return 'catégorie absente sans « À vérifier »'
  if (typeof review !== 'boolean') return '« À vérifier » illisible'
  if (typeof action !== 'string' || action.trim() === '') return 'action absente'
  if (booking !== null) {
    if (typeof booking !== 'object' || booking === undefined) return 'réservation illisible'
    const { day, service, covers } = booking as Record<string, unknown>
    if (typeof day !== 'string' || typeof service !== 'string') return 'jour ou service illisible'
    if (!Number.isInteger(covers)) return 'couverts illisibles'
  }
  if (typeof quote !== 'string') return 'extrait absent'
  if (issue !== null && typeof issue !== 'string') return 'issue illisible'
  return null
}

function readLines(path: string): unknown[] | null {
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'))
    return Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

export function inboxView(inbox: string = INBOX): InboxView {
  const triagePath = join(inbox, 'triage.json')
  const examplePath = join(inbox, 'triage.example.json')
  const source = existsSync(triagePath) ? 'triage' : existsSync(examplePath) ? 'example' : 'none'
  const lines = source === 'none' ? [] : readLines(source === 'triage' ? triagePath : examplePath)
  const byId = new Map<number, Record<string, unknown>>()
  for (const line of lines ?? []) {
    if (typeof line === 'object' && line !== null && Number.isInteger((line as Record<string, unknown>).id)) {
      byId.set((line as { id: number }).id, line as Record<string, unknown>)
    }
  }
  const rows = listRequests(inbox).map(({ id, from, subject, date, body }) => {
    const line = byId.get(id)
    byId.delete(id)
    const malformed = line === undefined ? null : malformation(line)
    return { id, from, subject, date, body, triage: line === undefined ? null : (line as InboxRowTriage), malformed }
  })
  return {
    source,
    error: lines === null ? `inbox/${source === 'triage' ? 'triage' : 'triage.example'}.json illisible : un tableau JSON est attendu` : null,
    rows,
    unknown: [...byId.keys()],
  }
}
