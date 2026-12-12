import { Hono } from 'hono'
import type { DatabaseSync } from 'node:sqlite'
import type { Models } from '../ai/models.ts'
import { analyzeRequest, listRequests, ModelUnavailable, REQUEST_IDS } from '../domain/requests.ts'
import { isRejection } from '../rejection.ts'
import { parseId } from './body.ts'
import { readSchedule } from '../domain/reservations.ts'
import { inboxView } from '../domain/inbox.ts'
import { evalsView } from '../domain/evals.ts'

export function officeRoutes(db: DatabaseSync, models: Models): Hono {
  const routes = new Hono()
  routes.get('/office/requests', (c) =>
    c.json({ models: { fast: models.fast.name, strong: models.strong.name, mode: models.mode }, requests: listRequests().filter((request) => REQUEST_IDS.includes(request.id)) }),
  )
  routes.post('/office/requests/:id/analyze', async (c) => {
    const id = parseId(c.req.param('id'))
    if (id === null) return c.json({ error: 'Demande inconnue' }, 404)
    let result
    try {
      result = await analyzeRequest(db, models, id)
    } catch (error) {
      if (!(error instanceof ModelUnavailable)) throw error
      return c.json({ error: `Modèle indisponible : ${error.message}` }, 502)
    }
    if (isRejection(result)) return c.json({ error: result.error }, result.status)
    return c.json(result)
  })
  routes.get('/office/schedule', (c) => c.json(readSchedule(db)))
  routes.get('/office/inbox', (c) => c.json(inboxView()))
  routes.get('/office/evals', (c) => c.json(evalsView()))
  return routes
}
