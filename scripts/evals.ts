import { writeFileSync } from 'node:fs'
import { modelsFromEnv } from '../src/ai/models.ts'
import { loadEnv } from '../src/env.ts'
import { MUTANTS, RESULTS_PATH, runEvals, type Mutant } from '../src/domain/evals.ts'

const USAGE = 'Usage : npm run evals [-- --runs <n>] [--mutant A|B|C]'

function option(args: string[], name: string): string | null {
  const at = args.indexOf(name)
  return at === -1 ? null : (args[at + 1] ?? '')
}

loadEnv()
const args = process.argv.slice(2)
const runs = Number(option(args, '--runs') ?? '1')
const mutant = option(args, '--mutant')
if (!Number.isInteger(runs) || runs < 1 || (mutant !== null && !(mutant in MUTANTS))) {
  console.error(USAGE)
  process.exit(2)
}
const results = await runEvals(modelsFromEnv(process.env), { runs, mutant: mutant as Mutant | null })
writeFileSync(RESULTS_PATH, `${JSON.stringify(results, null, 2)}\n`)
if (mutant !== null) console.log(`Mutant ${mutant} : ${MUTANTS[mutant as Mutant]}`)
for (const result of results.cases) {
  const mark = (ok: boolean) => (ok ? 'vert ' : 'ROUGE')
  console.log(`${result.id}  champs ${mark(result.checks.fields)}  décision ${mark(result.checks.decision)}  citation ${mark(result.checks.quote)}  ${result.title}`)
  for (const detail of result.details) console.log(`       ${detail}`)
}
const red = results.cases.filter((result) => !result.passed).length
console.log(`${results.cases.length - red} verts, ${red} rouge${red > 1 ? 's' : ''}, ${runs} lancement${runs > 1 ? 's' : ''} par cas. Résultat dans evals/results.json.`)
