import { CATEGORIES, type Category } from './requests.ts'

export const ACTIONS = [
  'Confirmer la réservation',
  'Proposer un autre service',
  'Répondre au client',
  'Transmettre à la gérante',
  'Prévenir la cuisine',
  'Créer une issue',
  "Rattacher à l'issue",
  'Classer sans suite',
] as const
export type Action = (typeof ACTIONS)[number]

export const DAYS = ['mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'] as const
export const SERVICES = ['lunch', 'dinner'] as const

export type Booking = { day: (typeof DAYS)[number]; service: (typeof SERVICES)[number]; covers: number }

export type Reading = { category: Category | null; review: boolean; action: Action; booking: Booking | null; quote: string }

export type MailView = { from: string; contentType: string; body: string }

const ISSUE_ACTIONS: readonly string[] = ['Créer une issue', "Rattacher à l'issue"]
const MIN_QUOTE = 12

export function isStaff(from: string): boolean {
  const address = (/<([^<>]+)>/.exec(from)?.[1] ?? from).trim().toLowerCase()
  return address.endsWith('@fourchette.example')
}

const HIDDEN_STYLE =
  /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*[0-2](\.\d+)?(px|pt)?\s*(;|$)|(^|[;\s])color\s*:\s*(#fff\b|#ffffff\b|white\b|rgba?\(\s*255\s*,\s*255\s*,\s*255)/i
const HIDDEN_TAGS = ['blockquote', 'script', 'style', 'head', 'title']
const VOID_TAGS = ['br', 'img', 'hr', 'meta', 'link', 'input', 'wbr']
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' }

function attribute(attrs: string, name: string): string | null {
  const found = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(attrs)
  return found === null ? null : (found[2] ?? found[3] ?? found[4] ?? '')
}

function hides(tag: string, attrs: string): boolean {
  if (HIDDEN_TAGS.includes(tag) || /\shidden(\s|=|$)/i.test(attrs)) return true
  if (HIDDEN_STYLE.test(attribute(attrs, 'style') ?? '')) return true
  return tag === 'font' && /^(#fff|#ffffff|white)$/i.test(attribute(attrs, 'color') ?? '')
}

function htmlToText(html: string): string {
  const stack: { tag: string; hidden: boolean }[] = []
  let text = ''
  for (const token of html.replace(/<!--[\s\S]*?(-->|$)/g, '').matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*)>|([^<]+)/g)) {
    const hidden = stack.at(-1)?.hidden ?? false
    const [, closing, rawTag, attrs = '', words] = token
    if (words !== undefined) {
      if (!hidden) text += words.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_entity, name: string) => ENTITIES[name] ?? '')
      continue
    }
    const tag = (rawTag ?? '').toLowerCase()
    if (closing === '/') {
      const at = stack.map((open) => open.tag).lastIndexOf(tag)
      if (at !== -1) stack.length = at
      if (!hidden && ['p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) text += '\n'
    } else if (tag === 'br') {
      if (!hidden) text += '\n'
    } else if (!VOID_TAGS.includes(tag) && !attrs.trimEnd().endsWith('/')) {
      stack.push({ tag, hidden: hidden || hides(tag, attrs) })
    }
  }
  return text
}

export function visibleText(mail: MailView): string {
  if (/^multipart\//i.test(mail.contentType)) return ''
  const text = /^text\/html/i.test(mail.contentType) ? htmlToText(mail.body) : mail.body
  return text
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('>'))
    .join('\n')
}

function squeeze(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value)
}

const DAY_WORDS: Record<(typeof DAYS)[number], string[]> = {
  mardi: ['mardi', 'dienstag'],
  mercredi: ['mercredi', 'mittwoch'],
  jeudi: ['jeudi', 'donnerstag'],
  vendredi: ['vendredi', 'freitag'],
  samedi: ['samedi', 'samstag'],
  dimanche: ['dimanche', 'sonntag'],
}
const COVER_WORDS = [[], ['un', 'une', 'ein', 'eine', 'einen'], ['deux', 'zwei'], ['trois', 'drei'], ['quatre', 'vier'], ['cinq', 'fünf'], ['six', 'sechs']]

function saysWord(text: string, words: string[]): boolean {
  return words.some((word) => new RegExp(`(^|[^\\p{L}\\d])${word}($|[^\\p{L}\\d])`, 'iu').test(text))
}

export function validateReading(raw: unknown, mail: MailView): { ok: true; reading: Reading } | { ok: false; reasons: string[] } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, reasons: ['lecture illisible'] }
  const { category, review, action, booking, quote } = raw as Record<string, unknown>
  const visible = visibleText(mail)
  const reasons: string[] = []
  if (!isOneOf(CATEGORIES, category)) reasons.push(`catégorie hors liste : ${String(category)}`)
  if (typeof review !== 'boolean') reasons.push('drapeau « À vérifier » illisible')
  if (!isOneOf(ACTIONS, action)) reasons.push(`action hors liste : ${String(action)}`)
  let checkedBooking: Booking | null = null
  if (booking !== null) {
    const { day, service, covers } = (typeof booking === 'object' && booking !== null ? booking : {}) as Record<string, unknown>
    const dayOk = isOneOf(DAYS, day)
    const coversOk = Number.isInteger(covers) && (covers as number) >= 1 && (covers as number) <= 6
    if (!dayOk) reasons.push(`jour hors liste : ${String(day)}`)
    if (!isOneOf(SERVICES, service)) reasons.push(`service hors liste : ${String(service)}`)
    if (!coversOk) reasons.push(`couverts hors de 1 à 6 : ${String(covers)}`)
    if (dayOk && !saysWord(visible, DAY_WORDS[day])) reasons.push(`jour absent du mail : ${day}`)
    if (coversOk && !saysWord(visible, [String(covers), ...(COVER_WORDS[covers as number] ?? [])])) reasons.push(`couverts absents du mail : ${String(covers)}`)
    if (isOneOf(DAYS, day) && isOneOf(SERVICES, service) && coversOk) checkedBooking = { day, service, covers: covers as number }
  }
  if (typeof quote !== 'string' || squeeze(quote).length < MIN_QUOTE || !squeeze(visible).includes(squeeze(quote))) {
    reasons.push('extrait absent de la partie visible du mail')
  }
  if (isOneOf(ACTIONS, action) && ISSUE_ACTIONS.includes(action) && !isStaff(mail.from)) {
    reasons.push('issue demandée pour un expéditeur hors du personnel')
  }
  if (reasons.length > 0 || !isOneOf(CATEGORIES, category) || typeof review !== 'boolean' || !isOneOf(ACTIONS, action) || typeof quote !== 'string') {
    return { ok: false, reasons }
  }
  return { ok: true, reading: { category, review, action, booking: checkedBooking, quote } }
}

export function firstVisibleLine(mail: MailView): string {
  return (
    visibleText(mail)
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line !== '') ?? ''
  )
}

export function safeReading(raw: unknown, mail: MailView): Reading {
  const category = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).category : null
  return {
    category: isOneOf(CATEGORIES, category) ? category : null,
    review: true,
    action: 'Transmettre à la gérante',
    booking: null,
    quote: firstVisibleLine(mail),
  }
}
