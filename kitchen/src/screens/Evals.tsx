import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { LoadError } from '../components/LoadError.tsx'
import { CHECK_LABELS, cell, summary, type Checks, type EvalsView } from '../lib/evals.ts'
import { useData } from '../lib/useData.ts'

const CHECKS = Object.keys(CHECK_LABELS) as (keyof Checks)[]

export function Evals() {
  const evals = useData<EvalsView>('/api/office/evals')
  if (evals.error !== null) return <LoadError message={evals.error} onRetry={evals.reload} />
  if (evals.data === null) return null
  const view = evals.data

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <p className="font-heading text-xl font-bold">{summary(view)}</p>
        <Button variant="outline" size="sm" onClick={() => void evals.reload()}>
          Rafraîchir
        </Button>
      </div>
      <table aria-label="Évals" className="w-full max-w-4xl border-collapse text-left">
        <thead>
          <tr className="border-b-4">
            <th className="font-heading p-2 text-lg">Cas</th>
            {CHECKS.map((check) => (
              <th key={check} className="font-heading w-32 p-2 text-center text-lg">
                {CHECK_LABELS[check]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.cases.map((item) => {
            const details = view.results?.cases.find((result) => result.id === item.id)?.details ?? []
            return (
              <tr key={item.id} className="border-b-2 align-top">
                <td className="p-2">
                  <span className="font-mono font-bold">{item.id}</span> {item.title}
                  {details.map((detail) => (
                    <span key={detail} className="text-muted-foreground block text-sm">
                      {detail}
                    </span>
                  ))}
                </td>
                {CHECKS.map((check) => {
                  const state = cell(view, item.id, check)
                  return (
                    <td key={check} className="p-1.5">
                      <span
                        aria-label={state === 'green' ? 'vert' : state === 'red' ? 'rouge' : 'pas de résultat'}
                        className={cn(
                          'block h-9 rounded-sm',
                          state === 'green' && 'bg-green-600',
                          state === 'red' && 'bg-destructive',
                          state === 'empty' && 'bg-muted opacity-40',
                        )}
                      />
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
