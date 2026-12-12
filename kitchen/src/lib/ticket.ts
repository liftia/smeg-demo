import type { Ticket } from '../contract.ts'

export function allStruck(ticket: Ticket): boolean {
  return ticket.lines.length > 0 && ticket.lines.every((line) => line.struck === true)
}

export function expected(ticket: Ticket): 'advance' | 'remove' {
  return allStruck(ticket) ? 'remove' : 'advance'
}
