import { describe, expect, it } from 'vitest'

import { EnvError, parseEnv } from '../../../src/config/env.js'

const valid = {
  API_PORT: '3100',
  DATABASE_URL: 'postgresql://jalon:jalon@localhost:5440/jalon',
  VALKEY_URL: 'redis://localhost:6390',
  APP_ORIGIN: 'http://localhost:5180',
}

describe('parseEnv : appels sortants', () => {
  it("lit la variable générale des réseaux privés comme l'ancienne, indépendamment", () => {
    expect(parseEnv(valid).OUTBOUND_ALLOW_PRIVATE_NETWORKS).toBeUndefined()
    expect(
      parseEnv({ ...valid, OUTBOUND_ALLOW_PRIVATE_NETWORKS: '' }).OUTBOUND_ALLOW_PRIVATE_NETWORKS,
    ).toBeUndefined()
    const parsed = parseEnv({
      ...valid,
      OUTBOUND_ALLOW_PRIVATE_NETWORKS: 'true',
      GITLAB_ALLOW_PRIVATE_NETWORKS: 'false',
    })
    expect([parsed.OUTBOUND_ALLOW_PRIVATE_NETWORKS, parsed.GITLAB_ALLOW_PRIVATE_NETWORKS]).toEqual([
      true,
      false,
    ])
    expect(() => parseEnv({ ...valid, OUTBOUND_ALLOW_PRIVATE_NETWORKS: 'yes' })).toThrow(EnvError)
  })

  it('le seuil de désactivation des webhooks vaut 20, se règle, et reste dans ses bornes', () => {
    expect(parseEnv(valid).WEBHOOK_DISABLE_AFTER).toBe(20)
    expect(parseEnv({ ...valid, WEBHOOK_DISABLE_AFTER: '' }).WEBHOOK_DISABLE_AFTER).toBe(20)
    expect(parseEnv({ ...valid, WEBHOOK_DISABLE_AFTER: '5' }).WEBHOOK_DISABLE_AFTER).toBe(5)
    expect(() => parseEnv({ ...valid, WEBHOOK_DISABLE_AFTER: '0' })).toThrow(EnvError)
  })
})
