import { describe, expect, it } from 'vitest'

import { EnvError, parseEnv } from '../../../src/config/env.js'

const valid = {
  API_PORT: '3100',
  DATABASE_URL: 'postgresql://jalon:jalon@localhost:5440/jalon',
  VALKEY_URL: 'redis://localhost:6390',
  APP_ORIGIN: 'http://localhost:5180',
}

describe('parseEnv : réseaux privés pour GitLab', () => {
  it('laisse la variable absente quand elle est vide ou non fournie', () => {
    expect(parseEnv(valid).GITLAB_ALLOW_PRIVATE_NETWORKS).toBeUndefined()
    expect(
      parseEnv({ ...valid, GITLAB_ALLOW_PRIVATE_NETWORKS: '' }).GITLAB_ALLOW_PRIVATE_NETWORKS,
    ).toBeUndefined()
  })

  it('lit true et false, et refuse toute autre valeur', () => {
    expect(
      parseEnv({ ...valid, GITLAB_ALLOW_PRIVATE_NETWORKS: 'true' }).GITLAB_ALLOW_PRIVATE_NETWORKS,
    ).toBe(true)
    expect(
      parseEnv({ ...valid, GITLAB_ALLOW_PRIVATE_NETWORKS: 'false' }).GITLAB_ALLOW_PRIVATE_NETWORKS,
    ).toBe(false)
    expect(() => parseEnv({ ...valid, GITLAB_ALLOW_PRIVATE_NETWORKS: 'yes' })).toThrow(EnvError)
  })
})
