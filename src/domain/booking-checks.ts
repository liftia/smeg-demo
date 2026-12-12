import type { DatabaseSync } from 'node:sqlite'
import { conflicts, freeTables, WEEK, type Booking, type Service } from './reservations.ts'

export type CheckKey = 'date' | 'open' | 'week' | 'party-size' | 'table' | 'allergens'

export type Check = { key: CheckKey; ok: boolean; blocking: boolean; text: string }

export type BookingInput = { date: string | null; service: Service | null; covers: number | null; allergies: string[] }

export type Assessment = {
  date: string | null
  checks: Check[]
  table: number | null
  conflicts: Booking[]
  alternatives: { date: string; service: Service }[]
}

export const ALLERGENS = ['gluten', 'lait', 'œuf', 'arachide', 'poisson', 'fruits à coque']

const MAX_COVERS = 6

const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const HEADER_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const DAY = 24 * 60 * 60 * 1000

function toIso(time: number): string {
  return new Date(time).toISOString().slice(0, 10)
}

function fromIso(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`)
}

function weekday(iso: string): number {
  return new Date(fromIso(iso)).getUTCDay()
}

export function formatDay(iso: string): string {
  const date = new Date(fromIso(iso))
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`
}

// L'heure et le fuseau de l'en-tête sont ignorés : seule compte la date écrite.
function headerDay(header: string): number | null {
  const match = /(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})/.exec(header)
  if (match === null) return null
  const month = HEADER_MONTHS.indexOf((match[2] ?? '').toLowerCase())
  if (month === -1) return null
  return Date.UTC(Number(match[3]), month, Number(match[1]))
}

// Un jour qui déborde du mois (31 novembre) ou un jour de semaine qui contredit la date : rien plutôt qu'une date fausse.
function checkedDate(year: number, month: number, day: number, weekdayName: string | undefined): string | null {
  const time = Date.UTC(year, month, day)
  const date = new Date(time)
  if (date.getUTCDate() !== day) return null
  if (weekdayName !== undefined && WEEKDAYS[date.getUTCDay()] !== weekdayName) return null
  return toIso(time)
}

export function resolveDate(quote: string, header: string): string | null {
  const mailDay = headerDay(header)
  if (mailDay === null) return null
  const text = quote.toLowerCase()
  const days = WEEKDAYS.join('|')

  const full = new RegExp(`(?:(${days})\\s+)?(\\d{1,2})(?:er)?\\s+(${MONTHS.join('|')})(?:\\s+(\\d{4}))?`).exec(text)
  if (full !== null) {
    const year = full[4] === undefined ? new Date(mailDay).getUTCFullYear() : Number(full[4])
    return checkedDate(year, MONTHS.indexOf(full[3] ?? ''), Number(full[2]), full[1])
  }

  const relative = new RegExp(`(${days})\\s+(prochain|dernier)`).exec(text)
  if (relative !== null) {
    const target = WEEKDAYS.indexOf(relative[1] ?? '')
    const step = relative[2] === 'prochain' ? 1 : -1
    let day = mailDay + step * DAY
    while (new Date(day).getUTCDay() !== target) day += step * DAY
    return toIso(day)
  }

  const numbered = new RegExp(`(${days})\\s+(\\d{1,2})\\b`).exec(text)
  if (numbered !== null) {
    const mail = new Date(mailDay)
    const day = Number(numbered[2])
    const month = mail.getUTCMonth() + (day < mail.getUTCDate() ? 1 : 0)
    return checkedDate(mail.getUTCFullYear(), month, day, numbered[1])
  }

  return null
}

function slotLabel(date: string, service: Service): string {
  return `${formatDay(date)} ${service === 'lunch' ? 'midi' : 'au soir'}`
}

function isBookable(date: string): boolean {
  return WEEK.includes(date) && weekday(date) !== 1
}

export function assessBooking(db: DatabaseSync, input: BookingInput, header: string, requestId: number | null): Assessment {
  const date = input.date === null ? null : resolveDate(input.date, header)
  const checks: Check[] = []

  checks.push(
    date === null
      ? { key: 'date', ok: false, blocking: true, text: 'Date introuvable ou illisible.' }
      : { key: 'date', ok: true, blocking: true, text: `Date : ${formatDay(date)} (« ${input.date} », d'après l'en-tête Date).` },
  )
  if (date !== null) {
    const monday = weekday(date) === 1
    checks.push({ key: 'open', ok: !monday, blocking: true, text: monday ? 'Fermé le lundi.' : `Ouvert le ${WEEKDAYS[weekday(date)]}.` })
    const inWeek = WEEK.includes(date)
    checks.push({
      key: 'week',
      ok: inWeek,
      blocking: true,
      text: inWeek ? 'Dans la semaine du 8 au 13 décembre.' : 'Hors de la semaine du 8 au 13 décembre.',
    })
  }

  if (input.covers === null) {
    checks.push({ key: 'party-size', ok: false, blocking: true, text: 'Nombre de couverts absent.' })
  } else {
    const fits = input.covers <= MAX_COVERS
    checks.push({
      key: 'party-size',
      ok: fits,
      blocking: true,
      text: fits ? `${input.covers} couverts : une table existe.` : `${input.covers} couverts : aucune table au-delà de ${MAX_COVERS}.`,
    })
  }

  let table: number | null = null
  let blocking: Booking[] = []
  const slot =
    date !== null && input.service !== null && input.covers !== null && input.covers <= MAX_COVERS
      ? { date, service: input.service, covers: input.covers }
      : null
  if (slot === null) {
    checks.push({ key: 'table', ok: false, blocking: true, text: 'Table non cherchée : date, service ou couverts manquants.' })
  } else {
    table = freeTables(db, slot.date, slot.service, slot.covers, requestId)[0] ?? null
    blocking = table === null ? conflicts(db, slot.date, slot.service, slot.covers, requestId) : []
    const taken = blocking.map((b) => `« ${b.name} » (table ${b.table})`).join(', ')
    checks.push(
      table === null
        ? {
            key: 'table',
            ok: false,
            blocking: true,
            text: `Aucune table libre de ${slot.covers} places ou plus ${slotLabel(slot.date, slot.service)} : ${taken}.`,
          }
        : { key: 'table', ok: true, blocking: true, text: `Table ${table} libre ${slotLabel(slot.date, slot.service)}.` },
    )
  }

  const unknown = input.allergies.filter((a) => !ALLERGENS.includes(a))
  checks.push(
    input.allergies.length === 0
      ? { key: 'allergens', ok: true, blocking: false, text: 'Aucune allergie signalée.' }
      : unknown.length > 0
        ? { key: 'allergens', ok: false, blocking: false, text: `Allergène hors de la liste de la carte : ${unknown.join(', ')}.` }
        : { key: 'allergens', ok: true, blocking: false, text: `Allergène de la carte : ${input.allergies.join(', ')}.` },
  )

  const alternatives: { date: string; service: Service }[] = []
  if (slot !== null && table === null) {
    const other: Service = slot.service === 'lunch' ? 'dinner' : 'lunch'
    const candidates = [
      { date: slot.date, service: other },
      { date: toIso(fromIso(slot.date) - DAY), service: slot.service },
      { date: toIso(fromIso(slot.date) + DAY), service: slot.service },
    ]
    for (const candidate of candidates) {
      if (isBookable(candidate.date) && freeTables(db, candidate.date, candidate.service, slot.covers, requestId).length > 0) {
        alternatives.push(candidate)
      }
    }
  }

  return { date, checks, table, conflicts: blocking, alternatives }
}
