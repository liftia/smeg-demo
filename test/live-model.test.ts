import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { checkModels } from '../src/ai/check.ts'
import { modelsFromEnv, type Usage } from '../src/ai/models.ts'

type Seen = { url: string; authorization: string; body: Record<string, unknown> }

async function readBody(request: IncomingMessage): Promise<string> {
  let text = ''
  for await (const chunk of request) text += String(chunk)
  return text
}

async function fakeProvider(status: number, answer: unknown): Promise<{ baseUrl: string; seen: Seen[]; close: () => void }> {
  const seen: Seen[] = []
  const server = createServer(async (request, response) => {
    seen.push({ url: request.url ?? '', authorization: request.headers.authorization ?? '', body: JSON.parse(await readBody(request)) })
    response.writeHead(status, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify(answer))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return { baseUrl: `http://127.0.0.1:${port}/v1`, seen, close: () => server.close() }
}

const ANSWER = { choices: [{ message: { content: '{ "ok": true }' } }], usage: { prompt_tokens: 12, completion_tokens: 4, cost: 0.0001 } }

test('live mode posts a chat completion and returns the message content', async () => {
  const provider = await fakeProvider(200, ANSWER)
  try {
    const models = modelsFromEnv({ AI_MODE: 'live', FAST_MODEL: 'rapide', STRONG_MODEL: 'fort', AI_BASE_URL: provider.baseUrl, AI_API_KEY: 'cle' })
    const answer = await models.fast.complete('consigne', 'texte', 'ignored')
    assert.equal(answer, '{ "ok": true }')
    assert.equal(provider.seen[0]?.url, '/v1/chat/completions')
    assert.equal(provider.seen[0]?.authorization, 'Bearer cle')
    assert.deepEqual(provider.seen[0]?.body, {
      model: 'rapide',
      temperature: 0,
      messages: [
        { role: 'system', content: 'consigne' },
        { role: 'user', content: 'texte' },
      ],
    })
  } finally {
    provider.close()
  }
})

test('live mode reports token usage and cost of each call', async () => {
  const provider = await fakeProvider(200, ANSWER)
  const usages: Usage[] = []
  try {
    const models = modelsFromEnv(
      { AI_MODE: 'live', FAST_MODEL: 'rapide', STRONG_MODEL: 'fort', AI_BASE_URL: `${provider.baseUrl}/`, AI_API_KEY: 'cle' },
      { onUsage: (usage) => usages.push(usage) },
    )
    await models.strong.complete('consigne', 'texte', 'ignored')
    assert.equal(provider.seen[0]?.url, '/v1/chat/completions')
    assert.deepEqual(usages, [{ model: 'fort', promptTokens: 12, completionTokens: 4, cost: 0.0001 }])
  } finally {
    provider.close()
  }
})

test('an HTTP error from the provider is thrown with its status', async () => {
  const provider = await fakeProvider(401, { error: { message: 'clé refusée' } })
  try {
    const models = modelsFromEnv({ AI_MODE: 'live', FAST_MODEL: 'rapide', STRONG_MODEL: 'fort', AI_BASE_URL: provider.baseUrl, AI_API_KEY: 'cle' })
    await assert.rejects(models.fast.complete('consigne', 'texte', 'ignored'), /HTTP 401 : clé refusée/)
  } finally {
    provider.close()
  }
})

test('live ai:check is OK without the replay mark', async () => {
  const provider = await fakeProvider(200, ANSWER)
  try {
    const result = await checkModels(
      modelsFromEnv({ AI_MODE: 'live', FAST_MODEL: 'rapide', STRONG_MODEL: 'fort', AI_BASE_URL: provider.baseUrl, AI_API_KEY: 'cle' }),
    )
    assert.deepEqual(result.lines, ['OK  FAST_MODEL    rapide', 'OK  STRONG_MODEL  fort'])
  } finally {
    provider.close()
  }
})

test('live mode without base URL or key is KO with its reason', async () => {
  const result = await checkModels(modelsFromEnv({ AI_MODE: 'live', FAST_MODEL: 'rapide', STRONG_MODEL: 'fort', AI_API_KEY: 'cle' }))
  assert.equal(result.lines[0], 'KO  FAST_MODEL    AI_BASE_URL non défini dans .env')
  const noKey = await checkModels(modelsFromEnv({ AI_MODE: 'live', FAST_MODEL: 'rapide', STRONG_MODEL: 'fort', AI_BASE_URL: 'http://127.0.0.1:9' }))
  assert.equal(noKey.lines[1], 'KO  STRONG_MODEL  AI_API_KEY non défini dans .env')
})
