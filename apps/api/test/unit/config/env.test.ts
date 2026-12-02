import { describe, expect, it } from 'vitest'

import { EnvError, parseEnv } from '../../../src/config/env.js'

const KEY = Buffer.alloc(32, 1).toString('base64')

const valid = {
  API_PORT: '3100',
  DATABASE_URL: 'postgresql://jalon:jalon@localhost:5440/jalon',
  VALKEY_URL: 'redis://localhost:6390',
  APP_ORIGIN: 'http://localhost:5180',
}

describe('parseEnv', () => {
  it('renvoie la configuration typée, avec NODE_ENV par défaut', () => {
    expect(parseEnv(valid)).toEqual({
      NODE_ENV: 'development',
      API_PORT: 3100,
      DATABASE_URL: valid.DATABASE_URL,
      VALKEY_URL: valid.VALKEY_URL,
      APP_ORIGIN: valid.APP_ORIGIN,
      SESSION_COOKIE_NAME: 'jalon_sid',
      SESSION_COOKIE_SECURE: false,
      PENDING_COOKIE_NAME: 'jalon_pending',
      APP_ENCRYPTION_KEY: undefined,
      SMTP_URL: undefined,
      MAIL_FROM: 'Jalon <jalon@localhost>',
      TRUSTED_PROXY_HOPS: 0,
      ATTACHMENTS_PATH: '../../var/attachments',
      ATTACHMENT_MAX_BYTES: 25 * 1024 * 1024,
      COLLAB_MAX_UPDATE_BYTES: 1_048_576,
      COLLAB_MAX_DOCUMENT_BYTES: 8_388_608,
      COLLAB_MAX_OPEN_DOCUMENTS: 200,
      COLLAB_MAX_DOCUMENTS_PER_USER: 20,
      COLLAB_STORE_DELAY_MS: 3000,
      COLLAB_UPGRADES_PER_USER: 60,
      COLLAB_UPGRADES_PER_ADDRESS: 240,
      PAGE_VERSION_MAX: 100,
      PAGE_VERSION_IDLE_MS: 600_000,
      WEBHOOK_DISABLE_AFTER: 20,
      MCP_ENABLED: true,
      MCP_PERSONAL_ENABLED: false,
      MCP_PERSONAL_REDIRECT_HOSTS: [],
      MCP_PERSONAL_REGISTRATIONS_PER_HOUR: 60,
      MCP_PERSONAL_CONNECTION_DAYS: 90,
    })
  })

  it('lit les connexions personnelles : désactivées par défaut, durée de 90 jours, bornée de 1 à 365', () => {
    expect(parseEnv(valid).MCP_PERSONAL_ENABLED).toBe(false)
    expect(parseEnv({ ...valid, MCP_PERSONAL_ENABLED: '' }).MCP_PERSONAL_ENABLED).toBe(false)
    expect(parseEnv({ ...valid, MCP_PERSONAL_ENABLED: 'true' }).MCP_PERSONAL_ENABLED).toBe(true)
    expect(parseEnv({ ...valid, MCP_PERSONAL_ENABLED: 'false' }).MCP_PERSONAL_ENABLED).toBe(false)
    expect(() => parseEnv({ ...valid, MCP_PERSONAL_ENABLED: 'oui' })).toThrow(
      /MCP_PERSONAL_ENABLED/,
    )
    expect(
      parseEnv({ ...valid, MCP_PERSONAL_CONNECTION_DAYS: '30' }).MCP_PERSONAL_CONNECTION_DAYS,
    ).toBe(30)
    expect(() => parseEnv({ ...valid, MCP_PERSONAL_CONNECTION_DAYS: '0' })).toThrow(
      /MCP_PERSONAL_CONNECTION_DAYS/,
    )
    expect(() => parseEnv({ ...valid, MCP_PERSONAL_CONNECTION_DAYS: '366' })).toThrow(
      /MCP_PERSONAL_CONNECTION_DAYS/,
    )
  })

  it('lit les hôtes de retour permis : noms exacts séparés par des virgules, en minuscules, sans port ni joker', () => {
    expect(
      parseEnv({
        ...valid,
        MCP_PERSONAL_REDIRECT_HOSTS: ' Assistant.example.com, xn--caf-dma.example ',
      }).MCP_PERSONAL_REDIRECT_HOSTS,
    ).toEqual(['assistant.example.com', 'xn--caf-dma.example'])
    for (const value of [
      'assistant.example.com:443',
      '*.example.com',
      'https://assistant.example.com',
      'assistant.example.com/cb',
      'café.example',
      '-bad.example.com',
    ]) {
      expect(() => parseEnv({ ...valid, MCP_PERSONAL_REDIRECT_HOSTS: value }), value).toThrow(
        /MCP_PERSONAL_REDIRECT_HOSTS/,
      )
    }
  })

  it('lit le plafond horaire des inscriptions : 60 par défaut, borné de 1 à 10000', () => {
    expect(
      parseEnv({ ...valid, MCP_PERSONAL_REGISTRATIONS_PER_HOUR: '5' })
        .MCP_PERSONAL_REGISTRATIONS_PER_HOUR,
    ).toBe(5)
    expect(() => parseEnv({ ...valid, MCP_PERSONAL_REGISTRATIONS_PER_HOUR: '0' })).toThrow(
      /MCP_PERSONAL_REGISTRATIONS_PER_HOUR/,
    )
  })

  it('lit MCP_ENABLED : actif par défaut ou vide, désactivé par false, et refuse une autre valeur', () => {
    expect(parseEnv({ ...valid, MCP_ENABLED: '' }).MCP_ENABLED).toBe(true)
    expect(parseEnv({ ...valid, MCP_ENABLED: 'true' }).MCP_ENABLED).toBe(true)
    expect(parseEnv({ ...valid, MCP_ENABLED: 'false' }).MCP_ENABLED).toBe(false)
    expect(() => parseEnv({ ...valid, MCP_ENABLED: 'non' })).toThrow(/MCP_ENABLED/)
  })

  it('lit les plafonds de co-édition, une valeur vide valant la valeur par défaut, et refuse une valeur hors bornes', () => {
    const parsed = parseEnv({
      ...valid,
      COLLAB_MAX_OPEN_DOCUMENTS: '5',
      COLLAB_STORE_DELAY_MS: '',
    })

    expect(parsed.COLLAB_MAX_OPEN_DOCUMENTS).toBe(5)
    expect(parsed.COLLAB_STORE_DELAY_MS).toBe(3000)
    for (const name of [
      'COLLAB_MAX_UPDATE_BYTES',
      'COLLAB_MAX_DOCUMENT_BYTES',
      'COLLAB_MAX_OPEN_DOCUMENTS',
      'COLLAB_STORE_DELAY_MS',
      'COLLAB_UPGRADES_PER_USER',
      'COLLAB_UPGRADES_PER_ADDRESS',
      'PAGE_VERSION_MAX',
      'PAGE_VERSION_IDLE_MS',
    ]) {
      expect(() => parseEnv({ ...valid, [name]: '0' }), name).toThrow(new RegExp(name))
      expect(() => parseEnv({ ...valid, [name]: 'abc' }), name).toThrow(new RegExp(name))
    }
  })

  it('refuse une variable manquante en la nommant', () => {
    const { DATABASE_URL: _removed, ...incomplete } = valid

    expect(() => parseEnv(incomplete)).toThrow(EnvError)
    expect(() => parseEnv(incomplete)).toThrow(/DATABASE_URL : variable manquante/)
  })

  it('lit le dossier et la taille maximale des pièces jointes, et refuse une taille hors bornes', () => {
    const parsed = parseEnv({
      ...valid,
      ATTACHMENTS_PATH: '/data/files',
      ATTACHMENT_MAX_BYTES: '1000',
    })

    expect(parsed.ATTACHMENTS_PATH).toBe('/data/files')
    expect(parsed.ATTACHMENT_MAX_BYTES).toBe(1000)
    expect(
      parseEnv({ ...valid, ATTACHMENTS_PATH: '', ATTACHMENT_MAX_BYTES: '' }).ATTACHMENT_MAX_BYTES,
    ).toBe(25 * 1024 * 1024)
    expect(() => parseEnv({ ...valid, ATTACHMENT_MAX_BYTES: '0' })).toThrow(/ATTACHMENT_MAX_BYTES/)
    expect(() => parseEnv({ ...valid, ATTACHMENT_MAX_BYTES: '3000000000' })).toThrow(
      /ATTACHMENT_MAX_BYTES/,
    )
    expect(() => parseEnv({ ...valid, ATTACHMENT_MAX_BYTES: '1.5' })).toThrow(
      /ATTACHMENT_MAX_BYTES/,
    )
  })

  it('refuse une valeur mal formée', () => {
    expect(() => parseEnv({ ...valid, API_PORT: 'abc' })).toThrow(/API_PORT : valeur invalide/)
    expect(() => parseEnv({ ...valid, API_PORT: '70000' })).toThrow(/API_PORT/)
    expect(() => parseEnv({ ...valid, DATABASE_URL: 'mysql://x/y' })).toThrow(/DATABASE_URL/)
    expect(() => parseEnv({ ...valid, VALKEY_URL: 'http://localhost' })).toThrow(/VALKEY_URL/)
    expect(() => parseEnv({ ...valid, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/)
    expect(() => parseEnv({ ...valid, SESSION_COOKIE_SECURE: 'yes' })).toThrow(
      /SESSION_COOKIE_SECURE/,
    )
  })

  it("n'accepte comme APP_ORIGIN qu'une origine exacte", () => {
    for (const origin of ['http://localhost:5180/', 'http://localhost:5180/app', 'ftp://x.test']) {
      expect(() => parseEnv({ ...valid, APP_ORIGIN: origin }), origin).toThrow(/APP_ORIGIN/)
    }
  })

  describe('en production', () => {
    const production = {
      ...valid,
      NODE_ENV: 'production',
      APP_ORIGIN: 'https://jalon.exemple.fr',
      SESSION_COOKIE_NAME: '__Host-jalon_sid',
      SESSION_COOKIE_SECURE: 'true',
      PENDING_COOKIE_NAME: '__Host-jalon_pending',
      APP_ENCRYPTION_KEY: KEY,
    }

    it('accepte des cookies __Host- et Secure et une clé de chiffrement', () => {
      expect(parseEnv(production)).toMatchObject({
        SESSION_COOKIE_NAME: '__Host-jalon_sid',
        SESSION_COOKIE_SECURE: true,
        PENDING_COOKIE_NAME: '__Host-jalon_pending',
        APP_ENCRYPTION_KEY: KEY,
      })
    })

    it.each([
      ['un nom sans __Host-', { SESSION_COOKIE_NAME: 'jalon_sid' }, /SESSION_COOKIE_NAME/],
      ['un cookie non Secure', { SESSION_COOKIE_SECURE: 'false' }, /SESSION_COOKIE_SECURE/],
      [
        "un cookie d'étape sans __Host-",
        { PENDING_COOKIE_NAME: 'jalon_pending' },
        /PENDING_COOKIE_NAME/,
      ],
      ['aucune clé de chiffrement', { APP_ENCRYPTION_KEY: undefined }, /APP_ENCRYPTION_KEY/],
      ['une clé de chiffrement vide', { APP_ENCRYPTION_KEY: '' }, /APP_ENCRYPTION_KEY/],
      [
        'les valeurs par défaut du développement',
        { SESSION_COOKIE_NAME: undefined, SESSION_COOKIE_SECURE: undefined },
        /SESSION_COOKIE_NAME[\s\S]*SESSION_COOKIE_SECURE/,
      ],
    ])('refuse de démarrer avec %s', (_label, override, expected) => {
      expect(() => parseEnv({ ...production, ...override })).toThrow(expected)
    })

    it("n'accepte un émetteur de connexion unique qu'en https", () => {
      const group = { OIDC_CLIENT_ID: 'id', OIDC_CLIENT_SECRET: 'secret' }

      expect(() =>
        parseEnv({ ...production, ...group, OIDC_ISSUER: 'http://gitlab.exemple.fr' }),
      ).toThrow(/OIDC_ISSUER/)
      expect(
        parseEnv({ ...production, ...group, OIDC_ISSUER: 'https://gitlab.exemple.fr' }),
      ).toMatchObject({ OIDC_ISSUER: 'https://gitlab.exemple.fr' })
    })
  })

  describe('connexion unique (OIDC)', () => {
    const group = {
      OIDC_ISSUER: 'https://gitlab.exemple.fr',
      OIDC_CLIENT_ID: 'identifiant',
      OIDC_CLIENT_SECRET: 'secret',
    }

    it('est désactivée quand le groupe est absent ou vide', () => {
      expect(parseEnv(valid).OIDC_ISSUER).toBeUndefined()
      const empty = parseEnv({
        ...valid,
        OIDC_ISSUER: '',
        OIDC_CLIENT_ID: '',
        OIDC_CLIENT_SECRET: '',
      })

      expect([empty.OIDC_ISSUER, empty.OIDC_CLIENT_ID, empty.OIDC_CLIENT_SECRET]).toEqual([
        undefined,
        undefined,
        undefined,
      ])
    })

    it('est active quand le groupe est complet', () => {
      expect(parseEnv({ ...valid, ...group })).toMatchObject(group)
    })

    it.each(['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET'])(
      'refuse de démarrer quand %s manque seul',
      (name) => {
        const partial: Record<string, string> = { ...group }
        delete partial[name]

        expect(() => parseEnv({ ...valid, ...partial })).toThrow(
          new RegExp(`${name} : variable manquante`),
        )
      },
    )

    it("refuse un émetteur qui n'est pas une URL", () => {
      expect(() => parseEnv({ ...valid, ...group, OIDC_ISSUER: 'gitlab' })).toThrow(/OIDC_ISSUER/)
    })
  })

  it('refuse une clé de chiffrement qui ne fait pas 32 octets', () => {
    const short = Buffer.alloc(16, 1).toString('base64')

    expect(() => parseEnv({ ...valid, APP_ENCRYPTION_KEY: short })).toThrow(/APP_ENCRYPTION_KEY/)
    expect(parseEnv({ ...valid, APP_ENCRYPTION_KEY: KEY }).APP_ENCRYPTION_KEY).toBe(KEY)
  })

  it("refuse un cookie d'étape qui porte le nom du cookie de session", () => {
    expect(() =>
      parseEnv({ ...valid, SESSION_COOKIE_NAME: 'meme', PENDING_COOKIE_NAME: 'meme' }),
    ).toThrow(/PENDING_COOKIE_NAME/)
  })

  it('lit TRUSTED_PROXY_HOPS, SMTP_URL et MAIL_FROM, et traite une valeur vide comme absente', () => {
    expect(
      parseEnv({
        ...valid,
        TRUSTED_PROXY_HOPS: '1',
        SMTP_URL: 'smtp://mailer:1025',
        MAIL_FROM: 'Jalon <a@b.fr>',
      }),
    ).toMatchObject({
      TRUSTED_PROXY_HOPS: 1,
      SMTP_URL: 'smtp://mailer:1025',
      MAIL_FROM: 'Jalon <a@b.fr>',
    })
    expect(
      parseEnv({ ...valid, SMTP_URL: '', MAIL_FROM: '', TRUSTED_PROXY_HOPS: '' }),
    ).toMatchObject({
      SMTP_URL: undefined,
      MAIL_FROM: 'Jalon <jalon@localhost>',
      TRUSTED_PROXY_HOPS: 0,
    })
    expect(() => parseEnv({ ...valid, TRUSTED_PROXY_HOPS: '-1' })).toThrow(/TRUSTED_PROXY_HOPS/)
    expect(() => parseEnv({ ...valid, SMTP_URL: 'http://x' })).toThrow(/SMTP_URL/)
  })

  it('liste toutes les variables fautives en une fois', () => {
    expect(() => parseEnv({})).toThrow(/API_PORT[\s\S]*DATABASE_URL[\s\S]*VALKEY_URL/)
  })
})
