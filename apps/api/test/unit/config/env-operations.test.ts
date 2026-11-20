import { describe, expect, it } from 'vitest'

import { parseEnv } from '../../../src/config/env.js'

const KEY_A = Buffer.alloc(32, 1).toString('base64')
const KEY_B = Buffer.alloc(32, 2).toString('base64')

const base = {
  API_PORT: '3000',
  DATABASE_URL: 'postgresql://jalon:jalon@localhost:5432/jalon',
  VALKEY_URL: 'redis://localhost:6379',
  APP_ORIGIN: 'http://localhost:5180',
}

describe('variables d exploitation', () => {
  it('laisse le jeton de supervision et l ancienne clé absents par défaut, et vides', () => {
    const env = parseEnv({ ...base, MONITORING_TOKEN: '', APP_ENCRYPTION_KEY_PREVIOUS: '' })

    expect(env.MONITORING_TOKEN).toBeUndefined()
    expect(env.APP_ENCRYPTION_KEY_PREVIOUS).toBeUndefined()
  })

  it('refuse un jeton de supervision court', () => {
    expect(() => parseEnv({ ...base, MONITORING_TOKEN: 'court' })).toThrow(/MONITORING_TOKEN/)
    expect(parseEnv({ ...base, MONITORING_TOKEN: 'a'.repeat(32) }).MONITORING_TOKEN).toBe(
      'a'.repeat(32),
    )
  })

  it('exige une ancienne clé bien formée, distincte de la clé actuelle, et une clé actuelle', () => {
    expect(
      parseEnv({ ...base, APP_ENCRYPTION_KEY: KEY_A, APP_ENCRYPTION_KEY_PREVIOUS: KEY_B }),
    ).toMatchObject({ APP_ENCRYPTION_KEY_PREVIOUS: KEY_B })
    expect(() =>
      parseEnv({ ...base, APP_ENCRYPTION_KEY: KEY_A, APP_ENCRYPTION_KEY_PREVIOUS: KEY_A }),
    ).toThrow(/APP_ENCRYPTION_KEY_PREVIOUS/)
    expect(() => parseEnv({ ...base, APP_ENCRYPTION_KEY_PREVIOUS: KEY_B })).toThrow(
      /APP_ENCRYPTION_KEY/,
    )
    expect(() =>
      parseEnv({ ...base, APP_ENCRYPTION_KEY: KEY_A, APP_ENCRYPTION_KEY_PREVIOUS: 'abc' }),
    ).toThrow(/APP_ENCRYPTION_KEY_PREVIOUS/)
  })
})
