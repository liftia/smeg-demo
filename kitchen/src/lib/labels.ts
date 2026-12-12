import type { TicketStatus } from '../contract.ts'

export const STATUS_LABELS: Record<TicketStatus, string> = {
  todo: 'À faire',
  'in-progress': 'En cours',
  ready: 'Prêt',
  served: 'Servi',
}
