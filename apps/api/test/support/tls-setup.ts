import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { authorityKeyPem, createAuthority } from './test-ca.js'

/** Le nom de l'autorité de confiance des tests de TLS. */
export const TEST_CA_NAME = 'Jalon test authority'

/**
 * Crée l'autorité jetable des tests de TLS et la déclare de confiance par la variable `NODE_EXTRA_CA_CERTS`, que Node
 * lit au démarrage de chaque processus : les processus de test, lancés après cette étape, la reprennent ; rien d'autre
 * sur la machine ne la connaît. Le dossier est effacé en fin d'exécution.
 */
export default function setup(): () => void {
  const dir = mkdtempSync(join(tmpdir(), 'jalon-test-tls-'))
  const authority = createAuthority(TEST_CA_NAME)
  writeFileSync(join(dir, 'ca.pem'), authority.certificatePem)
  writeFileSync(join(dir, 'ca.key'), authorityKeyPem(authority), { mode: 0o600 })
  process.env['NODE_EXTRA_CA_CERTS'] = join(dir, 'ca.pem')
  process.env['JALON_TEST_TLS_DIR'] = dir

  return () => {
    rmSync(dir, { recursive: true, force: true })
  }
}
