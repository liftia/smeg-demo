import { checkModels } from '../src/ai/check.ts'
import { modelsFromEnv } from '../src/ai/models.ts'
import { loadEnv } from '../src/env.ts'

loadEnv()
const result = await checkModels(modelsFromEnv(process.env))
for (const line of result.lines) console.log(line)
process.exitCode = result.ok ? 0 : 1
