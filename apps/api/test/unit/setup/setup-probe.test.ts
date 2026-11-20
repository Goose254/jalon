import { describe, expect, it } from 'vitest'

import { parseEnv } from '../../../src/config/env.js'
import { OidcProviderService } from '../../../src/oidc/oidc-provider.service.js'
import type { SettingsService } from '../../../src/settings/settings.service.js'

const KEY = Buffer.alloc(32, 9).toString('base64')

const production = parseEnv({
  NODE_ENV: 'production',
  API_PORT: '3100',
  DATABASE_URL: 'postgresql://jalon:jalon@localhost:5440/jalon',
  VALKEY_URL: 'redis://localhost:6390',
  APP_ORIGIN: 'https://jalon.example.com',
  SESSION_COOKIE_NAME: '__Host-jalon_sid',
  PENDING_COOKIE_NAME: '__Host-jalon_pending',
  SESSION_COOKIE_SECURE: 'true',
  APP_ENCRYPTION_KEY: KEY,
})

describe("essai d'un émetteur en production", () => {
  const provider = new OidcProviderService(production, {} as SettingsService)

  it.each([
    ['http://idp.example.com', 'https_required'],
    ['https://127.0.0.1', 'address_refused'],
    ['https://localhost', 'address_refused'],
    ['https://10.0.0.8', 'address_refused'],
    ['https://169.254.169.254/latest', 'address_refused'],
    ['https://[::1]', 'address_refused'],
    ['not a url', 'address_refused'],
  ])('%s -> %s, sans aucun appel', async (issuer, expected) => {
    expect(await provider.probe(issuer, false)).toBe(expected)
  })

  it("un émetteur de l'environnement reste exigé en https mais peut être sur un réseau privé", async () => {
    expect(await provider.probe('http://idp.internal', true)).toBe('https_required')
  })
})
