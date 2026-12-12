import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export type Model = {
  name: string | null
  complete: (instructions: string, input: string, replayKey: string) => Promise<string>
}

export type Models = { mode: string; fast: Model; strong: Model }

export type Usage = { model: string; promptTokens: number; completionTokens: number; cost: number | null }

export type ModelOptions = { replayDir?: string; onUsage?: (usage: Usage) => void }

const REPLAY_DIR = join(import.meta.dirname, '..', '..', 'data', 'replay')

function nameOf(value: string | undefined): string | null {
  return value === undefined || value.trim() === '' ? null : value.trim()
}

function replay(replayDir: string): Model['complete'] {
  return async (_instructions, _input, replayKey) => {
    try {
      return await readFile(join(replayDir, `${replayKey}.json`), 'utf8')
    } catch {
      throw new Error(`Aucune réponse enregistrée pour ${replayKey}`)
    }
  }
}

function numberOr(value: unknown, fallback: number | null): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function live(env: Record<string, string | undefined>, name: string | null, onUsage: ModelOptions['onUsage']): Model['complete'] {
  return async (instructions, input) => {
    const baseUrl = nameOf(env.AI_BASE_URL)
    const key = nameOf(env.AI_API_KEY)
    if (baseUrl === null) throw new Error('AI_BASE_URL non défini dans .env')
    if (key === null) throw new Error('AI_API_KEY non défini dans .env')
    const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: name,
        temperature: 0,
        messages: [
          { role: 'system', content: instructions },
          { role: 'user', content: input },
        ],
      }),
    })
    const body = (await response.json().catch(() => null)) as {
      choices?: { message?: { content?: unknown } }[]
      usage?: Record<string, unknown>
      error?: { message?: unknown }
    } | null
    if (!response.ok) {
      const reason = typeof body?.error?.message === 'string' ? body.error.message : response.statusText
      throw new Error(`HTTP ${response.status} : ${reason}`)
    }
    const usage = body?.usage
    onUsage?.({
      model: name ?? '',
      promptTokens: numberOr(usage?.prompt_tokens, 0) ?? 0,
      completionTokens: numberOr(usage?.completion_tokens, 0) ?? 0,
      cost: numberOr(usage?.cost, null),
    })
    const content = body?.choices?.[0]?.message?.content
    if (typeof content !== 'string') throw new Error('Réponse sans contenu')
    return content
  }
}

function model(env: Record<string, string | undefined>, mode: string, name: string | null, options: ModelOptions): Model {
  if (mode === 'replay') return { name, complete: replay(options.replayDir ?? REPLAY_DIR) }
  if (mode === 'live') return { name, complete: live(env, name, options.onUsage) }
  return {
    name,
    complete: async () => {
      throw new Error(`Mode ${mode} inconnu (replay ou live)`)
    },
  }
}

export function modelsFromEnv(env: Record<string, string | undefined>, options: ModelOptions = {}): Models {
  const mode = nameOf(env.AI_MODE) ?? 'replay'
  return {
    mode,
    fast: model(env, mode, nameOf(env.FAST_MODEL), options),
    strong: model(env, mode, nameOf(env.STRONG_MODEL), options),
  }
}
