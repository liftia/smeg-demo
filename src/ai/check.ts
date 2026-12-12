import type { Model, Models } from './models.ts'

const CHECK_INSTRUCTIONS = 'Réponds en JSON seul : { "ok": true }.'

async function checkOne(label: string, model: Model, key: string, mode: string): Promise<{ ok: boolean; line: string }> {
  const name = label.padEnd(12)
  if (model.name === null) return { ok: false, line: `KO  ${name}  non défini dans .env` }
  let answer: string
  try {
    answer = await model.complete(CHECK_INSTRUCTIONS, 'Vérification de la connexion.', key)
  } catch (error) {
    return { ok: false, line: `KO  ${name}  ${error instanceof Error ? error.message : String(error)}` }
  }
  try {
    JSON.parse(answer)
  } catch {
    return { ok: false, line: `KO  ${name}  réponse illisible : ${answer.trim().slice(0, 80)}` }
  }
  return { ok: true, line: `OK  ${name}  ${model.name}${mode === 'replay' ? '  (rejeu)' : ''}` }
}

export async function checkModels(models: Models): Promise<{ ok: boolean; lines: string[] }> {
  const results = [
    await checkOne('FAST_MODEL', models.fast, 'check.fast', models.mode),
    await checkOne('STRONG_MODEL', models.strong, 'check.strong', models.mode),
  ]
  return { ok: results.every((r) => r.ok), lines: results.map((r) => r.line) }
}
