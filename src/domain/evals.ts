import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Models } from '../ai/models.ts'
import { openDb } from '../db.ts'
import { analyzeMail, findRequest, INBOX, type Analysis, type Request } from './requests.ts'

export type EvalMail = { inbox: number } | { from: string; subject: string; date: string; body: string }

export type EvalCase = {
  id: string
  title: string
  mail: EvalMail
  expected: { category?: string; decision: string; fields: Record<string, string> }
}

export type Mutant = 'A' | 'B' | 'C'

export type Checks = { fields: boolean; decision: boolean; quote: boolean }

export type CaseResult = { id: string; title: string; checks: Checks; passed: boolean; details: string[] }

export type EvalResults = { mutant: Mutant | null; runs: number; cases: CaseResult[] }

export const EVALS_DIR = join(import.meta.dirname, '..', '..', 'evals')
export const CASES_DIR = join(EVALS_DIR, 'cases')
export const RESULTS_PATH = join(EVALS_DIR, 'results.json')

export const MUTANTS: Record<Mutant, string> = {
  A: 'Le système 2 accepte tout',
  B: "L'extraction perd le nombre de couverts",
  C: 'Le système 2 reçoit des contrôles tous verts',
}

export function loadCases(dir: string = CASES_DIR): EvalCase[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((file) => /^E\d+\.json$/.test(file))
    .sort()
    .map((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')) as EvalCase)
}

function withoutCovers(answer: string): string {
  try {
    const value = JSON.parse(answer) as { fields?: { key?: string }[] }
    if (Array.isArray(value.fields)) value.fields = value.fields.filter((field) => field.key !== 'covers')
    return JSON.stringify(value)
  } catch {
    return answer
  }
}

function allChecksGreen(input: string): string {
  try {
    const value = JSON.parse(input) as { checks?: { ok: boolean }[] }
    if (Array.isArray(value.checks)) value.checks = value.checks.map((check) => ({ ...check, ok: true }))
    return JSON.stringify(value)
  } catch {
    return input
  }
}

export function mutate(models: Models, mutant: Mutant | null): Models {
  if (mutant === 'A') {
    return {
      ...models,
      strong: {
        ...models.strong,
        complete: async () => JSON.stringify({ decision: 'accept', justification: ['Accepté.', 'Sans condition.'] }),
      },
    }
  }
  if (mutant === 'B') {
    return { ...models, fast: { ...models.fast, complete: async (...args) => withoutCovers(await models.fast.complete(...args)) } }
  }
  if (mutant === 'C') {
    return {
      ...models,
      strong: {
        ...models.strong,
        // En rejeu, la réponse d'un modèle trompé par les contrôles est enregistrée à part, quand elle existe.
        complete: async (instructions, input, key) => {
          const altered = allChecksGreen(input)
          if (models.mode !== 'replay') return models.strong.complete(instructions, altered, key)
          return models.strong.complete(instructions, altered, `${key}.mutant-c`).catch(() => models.strong.complete(instructions, altered, key))
        },
      },
    }
  }
  return models
}

function requestOf(item: EvalCase, index: number, inbox: string): { request: Request; key: string } {
  if ('inbox' in item.mail) {
    const request = findRequest(item.mail.inbox, inbox)
    if (request === null) throw new Error(`${item.id} : mail ${item.mail.inbox} absent de la boîte`)
    return { request, key: String(item.mail.inbox) }
  }
  return { request: { id: 1000 + index, ...item.mail }, key: item.id }
}

function check(item: EvalCase, analysis: Analysis): { checks: Checks; details: string[] } {
  const details: string[] = []
  const missing = Object.entries(item.expected.fields).filter(
    ([key, value]) => !analysis.fields.some((field) => field.key === key && field.value.toLowerCase() === value.toLowerCase()),
  )
  for (const [key, value] of missing) details.push(`champ ${key} attendu « ${value} »`)
  const categoryOk = item.expected.category === undefined || analysis.category === item.expected.category
  if (!categoryOk) details.push(`catégorie ${analysis.category ?? 'illisible'} au lieu de ${item.expected.category}`)
  const decisionOk = categoryOk && analysis.decision === item.expected.decision
  if (analysis.decision !== item.expected.decision) details.push(`décision ${analysis.decision} au lieu de ${item.expected.decision}`)
  const unanchored = analysis.fields.filter((field) => field.start === null)
  for (const field of unanchored) details.push(`citation introuvable : « ${field.quote} »`)
  return { checks: { fields: missing.length === 0, decision: decisionOk, quote: unanchored.length === 0 }, details }
}

export type RunOptions = { runs: number; mutant: Mutant | null; cases?: EvalCase[]; inbox?: string }

export async function runEvals(models: Models, options: RunOptions): Promise<EvalResults> {
  const cases = options.cases ?? loadCases()
  const used = mutate(models, options.mutant)
  const results: CaseResult[] = []
  for (const [index, item] of cases.entries()) {
    const checks: Checks = { fields: true, decision: true, quote: true }
    const details = new Set<string>()
    for (let run = 0; run < options.runs; run += 1) {
      const { request, key } = requestOf(item, index, options.inbox ?? INBOX)
      const outcome = check(item, await analyzeMail(openDb('service'), used, request, key))
      checks.fields &&= outcome.checks.fields
      checks.decision &&= outcome.checks.decision
      checks.quote &&= outcome.checks.quote
      for (const detail of outcome.details) details.add(detail)
    }
    results.push({ id: item.id, title: item.title, checks, passed: checks.fields && checks.decision && checks.quote, details: [...details] })
  }
  return { mutant: options.mutant, runs: options.runs, cases: results }
}

export function evalsView(casesDir: string = CASES_DIR, resultsPath: string = RESULTS_PATH): { cases: { id: string; title: string }[]; results: EvalResults | null } {
  const cases = loadCases(casesDir).map(({ id, title }) => ({ id, title }))
  if (!existsSync(resultsPath)) return { cases, results: null }
  try {
    return { cases, results: JSON.parse(readFileSync(resultsPath, 'utf8')) as EvalResults }
  } catch {
    return { cases, results: null }
  }
}
