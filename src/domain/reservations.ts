import type { DatabaseSync } from 'node:sqlite'

export type Service = 'lunch' | 'dinner'

export type Booking = { date: string; service: Service; table: number; covers: number; name: string; requestId: number | null }

export type Schedule = {
  days: {
    date: string
    services: { service: Service; tables: { number: number; seats: number; reservation: { name: string; covers: number } | null }[] }[]
  }[]
}

export const WEEK = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']
export const SERVICES: Service[] = ['lunch', 'dinner']

type TableRow = { number: number; seats: number }
type ReservationRow = { date: string; service: Service; table_number: number; covers: number; name: string; request_id: number | null }

function readTables(db: DatabaseSync): TableRow[] {
  return db.prepare('SELECT number, seats FROM tables ORDER BY number').all() as TableRow[]
}

function readReservations(db: DatabaseSync, date: string, service: Service): ReservationRow[] {
  return db
    .prepare('SELECT date, service, table_number, covers, name, request_id FROM reservations WHERE date = ? AND service = ?')
    .all(date, service) as ReservationRow[]
}

export function readSchedule(db: DatabaseSync): Schedule {
  const tables = readTables(db)
  return {
    days: WEEK.map((date) => ({
      date,
      services: SERVICES.map((service) => {
        const reservations = readReservations(db, date, service)
        return {
          service,
          tables: tables.map((table) => {
            const found = reservations.find((r) => r.table_number === table.number)
            return { ...table, reservation: found === undefined ? null : { name: found.name, covers: found.covers } }
          }),
        }
      }),
    })),
  }
}

export function freeTables(db: DatabaseSync, date: string, service: Service, covers: number, requestId: number | null): number[] {
  const taken = readReservations(db, date, service)
    .filter((r) => requestId === null || r.request_id !== requestId)
    .map((r) => r.table_number)
  return readTables(db)
    .filter((table) => table.seats >= covers && !taken.includes(table.number))
    .sort((a, b) => a.seats - b.seats || a.number - b.number)
    .map((table) => table.number)
}

export function conflicts(db: DatabaseSync, date: string, service: Service, covers: number, requestId: number | null): Booking[] {
  const big = readTables(db).filter((table) => table.seats >= covers).map((table) => table.number)
  return readReservations(db, date, service)
    .filter((r) => big.includes(r.table_number) && (requestId === null || r.request_id !== requestId))
    .map((r) => ({ date: r.date, service: r.service, table: r.table_number, covers: r.covers, name: r.name, requestId: r.request_id }))
}

export function addReservation(db: DatabaseSync, booking: Booking): void {
  db.prepare(
    `INSERT INTO reservations (date, service, table_number, covers, name, request_id) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (request_id) DO UPDATE SET date = excluded.date, service = excluded.service,
       table_number = excluded.table_number, covers = excluded.covers, name = excluded.name`,
  ).run(booking.date, booking.service, booking.table, booking.covers, booking.name, booking.requestId)
}

export function removeReservation(db: DatabaseSync, requestId: number): void {
  db.prepare('DELETE FROM reservations WHERE request_id = ?').run(requestId)
}
