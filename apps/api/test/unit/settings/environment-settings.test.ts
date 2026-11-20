import { describe, expect, it } from 'vitest'

import { parseEnv } from '../../../src/config/env.js'
import { classifyMailFailure } from '../../../src/mail/mail-failure.js'
import { AddressRefusal } from '../../../src/outbound/address-policy.js'
import { environmentSettings } from '../../../src/settings/setting-env.js'

const valid = {
  API_PORT: '3100',
  DATABASE_URL: 'postgresql://jalon:jalon@localhost:5440/jalon',
  VALKEY_URL: 'redis://localhost:6390',
  APP_ORIGIN: 'http://localhost:5180',
}

describe('environmentSettings', () => {
  it("ne verrouille rien quand l'environnement ne porte rien", () => {
    const result = environmentSettings(parseEnv(valid), false)

    expect(result.locked.size).toBe(0)
    expect(result.values).toEqual({})
  })

  it('lit SMTP_URL en hôte, port, sécurité et compte, et garde le mot de passe à part', () => {
    const result = environmentSettings(
      parseEnv({ ...valid, SMTP_URL: 'smtps://robot:p%40ss@smtp.example.com' }),
      false,
    )

    expect(result.values).toMatchObject({
      'mail.host': 'smtp.example.com',
      'mail.port': 465,
      'mail.security': 'tls',
      'mail.user': 'robot',
    })
    expect(result.secrets['mail.password']).toBe('p@ss')
    expect(result.locked.has('mail.password')).toBe(true)
    expect(result.locked.has('mail.fromAddress')).toBe(false)
  })

  it("ne tient MAIL_FROM pour imposé que s'il figure vraiment dans l'environnement", () => {
    const env = parseEnv({ ...valid, MAIL_FROM: 'Équipe <equipe@example.com>' })

    expect(environmentSettings(env, false).locked.has('mail.fromAddress')).toBe(false)
    expect(environmentSettings(env, true).values).toMatchObject({
      'mail.fromName': 'Équipe',
      'mail.fromAddress': 'equipe@example.com',
    })
  })

  it('verrouille les trois valeurs de la connexion unique ensemble', () => {
    const result = environmentSettings(
      parseEnv({
        ...valid,
        OIDC_ISSUER: 'https://gitlab.example.com',
        OIDC_CLIENT_ID: 'id',
        OIDC_CLIENT_SECRET: 'secret',
      }),
      false,
    )

    expect([...result.locked].sort()).toEqual(['oidc.clientId', 'oidc.clientSecret', 'oidc.issuer'])
    expect(result.secrets['oidc.clientSecret']).toBe('secret')
  })
})

describe('classifyMailFailure', () => {
  it.each([
    [new AddressRefusal('private_network'), 'address_refused'],
    [Object.assign(new Error('x'), { code: 'ETIMEDOUT' }), 'timeout'],
    [Object.assign(new Error('x'), { code: 'EAUTH' }), 'auth_failed'],
    [Object.assign(new Error('x'), { code: 'ECONNREFUSED' }), 'unreachable'],
    [Object.assign(new Error('x'), { code: 'ESOCKET', responseCode: 554 }), 'rejected'],
    [Object.assign(new Error('x'), { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' }), 'tls_failed'],
    [new Error('quelque chose'), 'failed'],
  ])('%#', (error, expected) => {
    expect(classifyMailFailure(error)).toBe(expected)
  })

  it("ne reprend jamais le texte de l'erreur", () => {
    const result = classifyMailFailure(new Error('220 BANNIERE'))

    expect(result).not.toContain('BANNIERE')
  })
})
