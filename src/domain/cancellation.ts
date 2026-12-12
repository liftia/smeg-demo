import type { DatabaseSync } from 'node:sqlite'
import type { TicketStatus } from '../../contract/ticket.ts'
import { reject } from '../rejection.ts'
import type { Rejection } from '../rejection.ts'

type SentLineRow = { station: 'kitchen' | 'bar'; status: TicketStatus | null }

function readSentLine(db: DatabaseSync, lineId: number): SentLineRow | undefined {
  return db
    .prepare(
      `SELECT categories.station, tickets.status
       FROM lines
       JOIN dishes ON dishes.id = lines.dish_id
       JOIN categories ON categories.name = dishes.category
       LEFT JOIN tickets ON tickets.dispatch_number = lines.dispatch
       WHERE lines.id = ? AND lines.dispatch IS NOT NULL`,
    )
    .get(lineId) as SentLineRow | undefined
}

function isStarted(line: SentLineRow | undefined): boolean {
  if (line === undefined || line.station === 'bar') return false
  return line.status !== null && line.status !== 'todo'
}

export function rejectIfStarted(db: DatabaseSync, lineId: number): Rejection | null {
  return isStarted(readSentLine(db, lineId)) ? reject(409, 'Déjà lancé en cuisine') : null
}

export type LineProgress = { ticketStatus: TicketStatus | null; cancellable: boolean }

export function lineProgress(db: DatabaseSync, lineId: number, cancelled: boolean): LineProgress {
  const line = readSentLine(db, lineId)
  const onTicket = !cancelled && line !== undefined && line.station === 'kitchen'
  return { ticketStatus: onTicket ? line.status : null, cancellable: !cancelled && !isStarted(line) }
}

export function changeMark(cancelled: boolean, modified: boolean): string | null {
  if (cancelled) return 'Annulé'
  return modified ? 'Modifié' : null
}
