import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const TEST_APP_ORIGIN = 'http://localhost:5180'

/** Dossier des pièces jointes des tests, sous le dossier temporaire du système. */
export const TEST_ATTACHMENTS_PATH = join(tmpdir(), 'jalon-test-attachments')

/** Clé de chiffrement des tests : 32 octets fixes, sans valeur ailleurs. */
export const TEST_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64')

/** Base Valkey réservée aux tests : les clés y sont vidées sans toucher aux données de développement. */
const TEST_VALKEY_DATABASE = '15'

/** Variables de l'API pour les tests : la base ciblée est toujours celle de test. */
export const loadTestEnv = (): Record<string, string> => {
  try {
    process.loadEnvFile(new URL('../../../../.env', import.meta.url))
  } catch {
    // Pas de .env : les valeurs par défaut du poste de développement s'appliquent.
  }

  const databaseUrl =
    process.env['TEST_DATABASE_URL'] ?? 'postgresql://jalon:jalon@localhost:5440/jalon_test'
  const databaseName = new URL(databaseUrl).pathname.slice(1)
  if (!databaseName.endsWith('_test')) {
    throw new Error(
      `Les tests refusent de tourner sur la base "${databaseName}" : son nom doit finir par _test.`,
    )
  }

  const valkeyUrl = new URL(process.env['VALKEY_URL'] ?? 'redis://localhost:6390')
  valkeyUrl.pathname = `/${TEST_VALKEY_DATABASE}`

  return {
    NODE_ENV: 'test',
    API_PORT: process.env['API_PORT'] ?? '3100',
    DATABASE_URL: databaseUrl,
    VALKEY_URL: valkeyUrl.toString(),
    APP_ORIGIN: TEST_APP_ORIGIN,
    SESSION_COOKIE_NAME: 'jalon_sid',
    SESSION_COOKIE_SECURE: 'false',
    PENDING_COOKIE_NAME: 'jalon_pending',
    APP_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
    // Vide : un SMTP_URL du .env ne doit jamais faire partir de courrier pendant les tests.
    SMTP_URL: '',
    MAIL_FROM: 'Jalon <jalon@localhost>',
    TRUSTED_PROXY_HOPS: '0',
    // Les fichiers des tests vont dans un dossier temporaire, jamais dans le dossier de développement.
    ATTACHMENTS_PATH: TEST_ATTACHMENTS_PATH,
    // Vides : la connexion du poste de développement ne doit jamais être jointe par les tests.
    OIDC_ISSUER: '',
    OIDC_CLIENT_ID: '',
    OIDC_CLIENT_SECRET: '',
  }
}
