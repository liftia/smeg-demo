import type { Models } from '../src/ai/models.ts'

export function fakeModels(answers: Record<string, string>): Models & { calls: string[] } {
  const calls: string[] = []
  const complete = async (_instructions: string, _input: string, key: string) => {
    calls.push(key)
    const answer = answers[key]
    if (answer === undefined) throw new Error(`pas de réponse pour ${key}`)
    return answer
  }
  return { mode: 'replay', fast: { name: 'rapide', complete }, strong: { name: 'fort', complete }, calls }
}
