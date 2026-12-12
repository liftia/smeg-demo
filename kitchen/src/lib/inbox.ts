import { SERVICE_LABELS, type Service, type Span } from './office.ts'

export type InboxBooking = { day: string; service: string; covers: number }

export type InboxTriage = {
  id: number
  category: string | null
  review: boolean
  action: string
  booking: InboxBooking | null
  quote: string
  issue: string | null
}

export type InboxRow = {
  id: number
  from: string
  subject: string
  date: string
  body: string
  triage: InboxTriage | null
  malformed: string | null
}

export type InboxView = { source: 'triage' | 'example' | 'none'; error: string | null; rows: InboxRow[]; unknown: number[] }

export function bookingText(booking: InboxBooking | null): string {
  if (booking === null) return ''
  const service = SERVICE_LABELS[booking.service as Service] ?? booking.service
  return `${booking.day} ${service}, ${booking.covers} couvert${booking.covers > 1 ? 's' : ''}`
}

export function quoteSpan(body: string, quote: string): Span | null {
  const words = quote.trim().split(/\s+/).filter((word) => word !== '')
  if (words.length === 0) return null
  const pattern = new RegExp(words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'))
  const match = pattern.exec(body)
  return match === null ? null : { start: match.index, end: match.index + match[0].length }
}

export function senderName(from: string): string {
  return from.replace(/<[^>]*>/, '').trim() || from
}
