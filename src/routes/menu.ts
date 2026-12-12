import { Hono } from 'hono'
import type { DatabaseSync } from 'node:sqlite'
import { readMenu, readTables } from '../domain/menu.ts'
import { remainingByDish } from '../domain/sold-out.ts'
import { readyTables } from '../domain/tickets.ts'

export function menuRoutes(db: DatabaseSync): Hono {
  const routes = new Hono()
  routes.get('/health', (c) => c.json({ ok: true }))
  routes.get('/menu', (c) => {
    const remaining = remainingByDish(db)
    return c.json(
      readMenu(db).map((dish) => {
        const left = remaining.get(dish.id)
        return left === undefined ? dish : { ...dish, remaining: left }
      }),
    )
  })
  routes.get('/tables', (c) => {
    const ready = readyTables(db)
    return c.json(readTables(db).map((table) => ({ ...table, ready: ready.has(table.number) })))
  })
  return routes
}
