import { existsSync } from 'node:fs'
import { join } from 'node:path'

export function loadEnv(): void {
  const path = join(import.meta.dirname, '..', '.env')
  if (existsSync(path)) process.loadEnvFile(path)
}
