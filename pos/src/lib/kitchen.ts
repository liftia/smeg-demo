import type { OrderLine, TicketStatus } from '../types.ts'
import { lineLabel } from './labels.ts'

const TICKET_LABELS: Record<TicketStatus, string> = {
  todo: 'À faire',
  'in-progress': 'En cours',
  ready: 'Prêt',
  served: 'Servi',
}

export function stockLabel(remaining: number | undefined): string | null {
  if (remaining === undefined) return null
  return remaining === 0 ? 'Épuisé' : `reste ${remaining}`
}

export function sentLineLabel(line: OrderLine): string {
  const label = lineLabel(line)
  return line.ticketStatus === undefined || line.ticketStatus === null ? label : `${label} · ${TICKET_LABELS[line.ticketStatus]}`
}
