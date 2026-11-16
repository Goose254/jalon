import { execFileSync } from 'node:child_process'

import { loadTestEnv } from './test-env.js'

/** Applique les migrations sur la base de test avant les tests de l'API. */
export default function setup(): void {
  const env = { ...process.env, ...loadTestEnv() }
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], { env, stdio: 'inherit' })
}
