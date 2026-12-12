import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { modelsFromEnv } from '../src/ai/models.ts'
import { loadEnv } from '../src/env.ts'
import { triageCommand } from '../src/domain/triage.ts'

const USAGE = 'Usage : npm run triage [-- --reading <n>=<fichier.json>]'

function readOverrides(args: string[]): Map<number, unknown> | string {
  const overrides = new Map<number, unknown>()
  for (let index = 0; index < args.length; index += 1) {
    const match = args[index] === '--reading' ? /^(\d+)=(.+)$/.exec(args[index + 1] ?? '') : null
    if (match === null) return USAGE
    overrides.set(Number(match[1]), JSON.parse(readFileSync(match[2] ?? '', 'utf8')))
    index += 1
  }
  return overrides
}

loadEnv()
const overrides = readOverrides(process.argv.slice(2))
if (typeof overrides === 'string') {
  console.error(overrides)
  process.exit(2)
}
const { rows, refusals } = await triageCommand(modelsFromEnv(process.env), { inbox: join(import.meta.dirname, '..', 'inbox'), overrides })
for (const refusal of refusals) console.error(`Mail ${String(refusal.id).padStart(2, '0')} : lecture refusée (${refusal.reasons.join(' ; ')})`)
console.log(`${rows.length} lignes écrites dans inbox/triage.json, dont ${rows.filter((row) => row.review).length} à vérifier.`)
