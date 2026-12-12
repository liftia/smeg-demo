export type Checks = { fields: boolean; decision: boolean; quote: boolean }

export type CaseResult = { id: string; title: string; checks: Checks; passed: boolean; details: string[] }

export type EvalsView = {
  cases: { id: string; title: string }[]
  results: { mutant: string | null; runs: number; cases: CaseResult[] } | null
}

export const CHECK_LABELS: Record<keyof Checks, string> = { fields: 'Champs', decision: 'Décision', quote: 'Citation' }

export function cell(view: EvalsView, id: string, check: keyof Checks): 'green' | 'red' | 'empty' {
  const result = view.results?.cases.find((item) => item.id === id)
  if (result === undefined) return 'empty'
  return result.checks[check] ? 'green' : 'red'
}

export function summary(view: EvalsView): string {
  if (view.results === null) return 'Pas encore lancé : npm run evals, dans l’API'
  const red = view.results.cases.filter((item) => !item.passed).length
  const green = view.results.cases.length - red
  const runs = view.results.runs
  return [
    view.results.mutant === null ? 'Chaîne de référence' : `Mutant ${view.results.mutant}`,
    `${runs} lancement${runs > 1 ? 's' : ''} par cas`,
    `${green} vert${green > 1 ? 's' : ''}, ${red} rouge${red > 1 ? 's' : ''}`,
  ].join(' · ')
}
