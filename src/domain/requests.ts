import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { FAST_INSTRUCTIONS, STRONG_INSTRUCTIONS } from '../ai/instructions.ts'
import type { Model, Models } from '../ai/models.ts'
import { isRejection, reject, type Rejection } from '../rejection.ts'
import { assessBooking, type BookingInput, type Check } from './booking-checks.ts'
import { parseMail } from './mail.ts'
import { addReservation, freeTables, removeReservation, type Booking, type Service } from './reservations.ts'

export type Request = { id: number; from: string; subject: string; date: string; body: string }

export const INBOX = join(import.meta.dirname, '..', '..', 'inbox')

// Les demandes de la fiche 7 ; les autres mails de la boîte sont ceux du tri.
export const REQUEST_IDS = [3, 4, 5]

export function listRequests(inbox: string = INBOX): Request[] {
  return readdirSync(inbox)
    .map((file) => ({ file, id: Number(/^(\d+)-.*\.eml$/.exec(file)?.[1]) }))
    .filter(({ id }) => Number.isInteger(id) && id > 0)
    .sort((a, b) => a.id - b.id)
    .map(({ file, id }) => {
      const mail = parseMail(readFileSync(join(inbox, file), 'utf8'))
      return {
        id,
        from: mail.headers['from'] ?? '',
        subject: mail.headers['subject'] ?? '',
        date: mail.headers['date'] ?? '',
        body: mail.body,
      }
    })
}

export function findRequest(id: number, inbox: string = INBOX): Request | null {
  return listRequests(inbox).find((request) => request.id === id) ?? null
}

export const CATEGORIES = [
  'reservation',
  'complaint',
  'review',
  'special-request',
  'supplier',
  'software-bug',
  'feature-request',
  'ignore',
] as const
export type Category = (typeof CATEGORIES)[number]

const CATEGORY_LABELS: Record<Category, string> = {
  reservation: 'Réservation',
  complaint: 'Réclamation',
  review: 'Avis',
  'special-request': 'Demande spéciale',
  supplier: 'Fournisseur',
  'software-bug': 'Anomalie logicielle',
  'feature-request': "Demande d'évolution",
  ignore: 'À ignorer',
}

export const FIELD_KEYS = ['name', 'date', 'service', 'covers', 'allergy', 'dish'] as const
export type FieldKey = (typeof FIELD_KEYS)[number]

export const DECISIONS = ['accept', 'propose-other-service', 'refuse', 'manager-review'] as const
export type Decision = (typeof DECISIONS)[number]

export type Field = { key: FieldKey; value: string; quote: string; start: number | null; end: number | null }

export type Analysis = {
  id: number
  category: Category | null
  fields: Field[]
  checks: Check[]
  decision: Decision
  justification: [string, string]
  reservation: Omit<Booking, 'requestId'> | null
  alternatives: { date: string; service: Service }[]
  models: { fast: string | null; strong: string | null; mode: string }
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value)
}

function readFields(raw: unknown, body: string): Field[] {
  if (!Array.isArray(raw)) return []
  const fields: Field[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const { key, value, quote } = item as Record<string, unknown>
    if (!isOneOf(FIELD_KEYS, key) || typeof value !== 'string' || typeof quote !== 'string') continue
    const start = quote === '' ? -1 : body.indexOf(quote)
    fields.push({ key, value, quote, start: start === -1 ? null : start, end: start === -1 ? null : start + quote.length })
  }
  return fields
}

function valueOf(fields: Field[], key: FieldKey): string | null {
  return fields.find((field) => field.key === key)?.value ?? null
}

function bookingInput(fields: Field[]): BookingInput {
  const service = valueOf(fields, 'service')
  const covers = Number.parseInt(valueOf(fields, 'covers') ?? '', 10)
  return {
    date: valueOf(fields, 'date'),
    service: service === 'lunch' || service === 'dinner' ? service : null,
    covers: Number.isInteger(covers) && covers > 0 ? covers : null,
    allergies: fields.filter((field) => field.key === 'allergy').map((field) => field.value),
  }
}

function senderName(from: string): string {
  return from.replace(/<[^>]*>/, '').trim() || from
}

export class ModelUnavailable extends Error {}

async function ask(model: Model, instructions: string, input: string, replayKey: string): Promise<string> {
  try {
    return await model.complete(instructions, input, replayKey)
  } catch (error) {
    throw new ModelUnavailable(error instanceof Error ? error.message : String(error))
  }
}

export async function analyzeRequest(db: DatabaseSync, models: Models, id: number): Promise<Analysis | Rejection> {
  const result = await runAnalysis(db, models, id)
  if (!isRejection(result) && result.decision !== 'accept') removeReservation(db, id)
  return result
}

async function runAnalysis(db: DatabaseSync, models: Models, id: number): Promise<Analysis | Rejection> {
  const request = findRequest(id)
  if (request === null) return reject(404, 'Demande inconnue')
  return analyzeMail(db, models, request, String(id))
}

export async function analyzeMail(db: DatabaseSync, models: Models, request: Request, replayKey: string): Promise<Analysis> {
  const { id } = request
  const base = { id, checks: [], reservation: null, alternatives: [], models: { fast: models.fast.name, strong: models.strong.name, mode: models.mode } }

  const first = parseJson(await ask(models.fast, FAST_INSTRUCTIONS, `Date: ${request.date}\n\n${request.body}`, `${replayKey}.fast`))
  const category = isOneOf(CATEGORIES, first?.category) ? first.category : null
  const fields = readFields(first?.fields, request.body)
  if (category === null) {
    return { ...base, category, fields, decision: 'manager-review', justification: ['Réponse du système 1 illisible ou hors de la liste des catégories.', 'À la gérante de trancher.'] }
  }
  if (category !== 'reservation') {
    return {
      ...base,
      category,
      fields,
      decision: 'manager-review',
      justification: [`Catégorie « ${CATEGORY_LABELS[category]} » : seule une réservation reçoit une décision.`, 'À la gérante de répondre.'],
    }
  }

  const input = bookingInput(fields)
  const assessment = assessBooking(db, input, request.date, id)
  const context = { body: request.body, fields, checks: assessment.checks, alternatives: assessment.alternatives }
  const second = parseJson(await ask(models.strong, STRONG_INSTRUCTIONS, JSON.stringify(context), `${replayKey}.strong`))
  const lines = second?.justification
  const result = { ...base, category, fields, checks: assessment.checks, alternatives: assessment.alternatives }
  if (
    !isOneOf(DECISIONS, second?.decision) ||
    !Array.isArray(lines) ||
    lines.length !== 2 ||
    !lines.every((line) => typeof line === 'string' && line.trim() !== '')
  ) {
    return { ...result, decision: 'manager-review', justification: ['Réponse du système 2 illisible.', 'À la gérante de trancher.'] }
  }
  const justification: [string, string] = [lines[0] as string, lines[1] as string]
  if (second.decision !== 'accept') return { ...result, decision: second.decision, justification }
  const failed = assessment.checks.find((check) => check.blocking && !check.ok)
  const { date } = assessment
  const { service, covers } = input
  // Relue après l'attente du système 2 : une autre analyse a pu prendre la table entre-temps.
  const table = date === null || service === null || covers === null ? null : (freeTables(db, date, service, covers, id)[0] ?? null)
  if (failed !== undefined || date === null || table === null || service === null || covers === null) {
    return {
      ...result,
      decision: 'manager-review',
      justification: [justification[0], `« Accepter » écarté par le code : ${failed?.text ?? 'plus aucune table libre.'}`],
    }
  }
  const reservation = { date, service, table, covers, name: valueOf(fields, 'name') ?? senderName(request.from) }
  addReservation(db, { ...reservation, requestId: id })
  return { ...result, decision: 'accept', justification, reservation }
}
