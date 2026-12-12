import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { issuesCommand } from '../src/domain/issues.ts'

const args = process.argv.slice(2)
const at = args.indexOf('--repo')
const repo = at === -1 ? null : (args[at + 1] ?? '')
if (repo !== null && !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
  console.error('Usage : npm run issues [-- --repo <propriétaire/dépôt> --yes]')
  process.exit(2)
}
try {
  const report = issuesCommand({
    inbox: join(import.meta.dirname, '..', 'inbox'),
    repo,
    yes: args.includes('--yes'),
    gh: (ghArgs) => {
      const end = spawnSync('gh', ghArgs, { encoding: 'utf8' })
      return { status: end.status ?? 1, stdout: end.stdout ?? '', stderr: `${end.stderr ?? ''}${end.error?.message ?? ''}` }
    },
  })
  for (const line of report) console.log(line)
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
