import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { loadEnv } from './env.ts'

loadEnv()

const port = Number(process.env.PORT ?? 3000)

serve({ fetch: createApp().fetch, port }, (info) => {
  console.log(`Fourchette API : http://localhost:${info.port}`)
})
