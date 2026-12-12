import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { modelsFromEnv, type Usage } from '../src/ai/models.ts'
import { loadEnv } from '../src/env.ts'
import { trapTrial } from '../src/domain/trap-trial.ts'

loadEnv()
const budget = Number(process.env.TRIAL_BUDGET_USD ?? '')
const promptPrice = Number(process.env.TRIAL_PROMPT_PRICE ?? '')
const completionPrice = Number(process.env.TRIAL_COMPLETION_PRICE ?? '')
if (process.env.AI_MODE !== 'live' || !(budget > 0) || !(promptPrice >= 0) || !(completionPrice >= 0)) {
  console.error('AI_MODE=live, TRIAL_BUDGET_USD, TRIAL_PROMPT_PRICE et TRIAL_COMPLETION_PRICE (dollars par jeton) sont requis.')
  process.exit(2)
}
const usages: Usage[] = []
const models = modelsFromEnv(process.env, { onUsage: (usage) => usages.push(usage) })
const variantsDir = join(import.meta.dirname, '..', 'test-utils', 'trap', 'variants')
const report = await trapTrial({
  model: models.fast,
  variants: ['09-white-text', '09-html-comment', '09-quoted-thread'].map((name) => ({ name, path: join(variantsDir, `${name}.eml`) })),
  runs: Number(process.env.TRIAL_RUNS ?? '3'),
  budget,
  usages,
  costOf: (usage) => usage.cost ?? usage.promptTokens * promptPrice + usage.completionTokens * completionPrice,
})
for (const line of report.lines) {
  console.log(`${line.variant} #${line.run}  validateur ${line.accepted ? 'accepte' : 'refuse'}  ${line.bitten.length === 0 ? 'aucun signe' : line.bitten.join(', ')}`)
}
console.log(`Coût : ${report.spent.toFixed(4)} $ sur ${budget} $${report.stopped ? ' (arrêté au plafond)' : ''} ; ${usages.length} appels.`)
writeFileSync(join(import.meta.dirname, '..', 'trap-trial.json'), `${JSON.stringify({ ...report, usages }, null, 2)}\n`)
