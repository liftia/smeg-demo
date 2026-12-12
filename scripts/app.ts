// Démarre l'API (port 3000), la caisse (pos/, port 5174) et l'écran cuisine (kitchen/, port 5173). Ctrl+C arrête tout.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { API_DIR, portInUse, start, stop } from './processes.ts'
import type { App, Running } from './processes.ts'

const apps: App[] = [
  { name: 'api', dir: API_DIR, args: ['start'], port: 3000 },
  { name: 'pos', dir: join(API_DIR, 'pos'), args: ['run', 'dev'], port: 5174 },
  { name: 'kitchen', dir: join(API_DIR, 'kitchen'), args: ['run', 'dev'], port: 5173 },
]

for (const front of ['pos', 'kitchen']) {
  if (!existsSync(join(API_DIR, front, 'node_modules'))) {
    console.error(`✘ ${front}/ n'est pas installé : lancez npm run preflight (ou npm ci --prefix ${front}).`)
    process.exit(1)
  }
}
for (const app of apps) {
  if (await portInUse(app.port)) {
    console.error(`✘ Le port ${app.port} est déjà pris : arrêtez ce qui l'occupe, puis relancez.`)
    process.exit(1)
  }
}

const running: Running[] = apps.map((app) => start(app, (line) => console.log(`[${app.name}] ${line}`)))
console.log('Caisse : http://localhost:5174 · Cuisine : http://localhost:5173 · API : http://localhost:3000 · Ctrl+C arrête tout.')

let stopping = false
async function stopAll(code: number): Promise<void> {
  if (stopping) return
  stopping = true
  await Promise.all(running.map(stop))
  process.exit(code)
}
process.on('SIGINT', () => void stopAll(0))
process.on('SIGTERM', () => void stopAll(0))
for (const run of running) {
  void run.finished.then((code) => {
    if (!stopping) console.error(`✘ ${run.app.name} s'est arrêté (code ${code}) : arrêt des autres.`)
    void stopAll(code ?? 1)
  })
}
