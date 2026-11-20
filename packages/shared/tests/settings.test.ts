import { describe, expect, it } from 'vitest'

import {
  SECRET_SETTING_KEYS,
  SETTING_DEFAULTS,
  generalSettingsSchema,
  isPlainSettingKey,
  isSecretSettingKey,
  isTimeZone,
  mailSettingsSchema,
  oidcSettingsSchema,
  settingSchemas,
} from '../src/settings.js'

describe('formes des réglages', () => {
  it('chaque défaut est une valeur valide de sa clé', () => {
    for (const [key, value] of Object.entries(SETTING_DEFAULTS)) {
      expect(isPlainSettingKey(key), key).toBe(true)
      expect(settingSchemas[key as keyof typeof settingSchemas].safeParse(value).success, key).toBe(
        true,
      )
    }
  })

  it('sépare les clés secrètes des clés lisibles', () => {
    for (const key of SECRET_SETTING_KEYS) {
      expect(isSecretSettingKey(key)).toBe(true)
      expect(isPlainSettingKey(key)).toBe(false)
    }
  })

  it('ne connaît que des fuseaux IANA', () => {
    expect(isTimeZone('Europe/Paris')).toBe(true)
    expect(isTimeZone('UTC')).toBe(true)
    expect(isTimeZone('Mars/Phobos')).toBe(false)
    expect(isTimeZone('')).toBe(false)
  })

  it('valide le nom, le fuseau et le format de date', () => {
    const valid = { name: 'Atelier', timezone: 'Europe/Paris', dateFormat: 'long' }

    expect(generalSettingsSchema.safeParse(valid).success).toBe(true)
    expect(generalSettingsSchema.safeParse({ ...valid, name: '  ' }).success).toBe(false)
    expect(generalSettingsSchema.safeParse({ ...valid, name: 'a\nb' }).success).toBe(false)
    expect(generalSettingsSchema.safeParse({ ...valid, dateFormat: 'full' }).success).toBe(false)
  })

  it('valide le courrier : hôte, port, chiffrement, adresse', () => {
    const valid = {
      host: 'smtp.example.com',
      port: 587,
      security: 'starttls',
      user: null,
      fromName: '',
      fromAddress: 'jalon@example.com',
    }

    expect(mailSettingsSchema.safeParse(valid).success).toBe(true)
    expect(mailSettingsSchema.safeParse({ ...valid, host: 'a b' }).success).toBe(false)
    expect(mailSettingsSchema.safeParse({ ...valid, port: 70000 }).success).toBe(false)
    expect(mailSettingsSchema.safeParse({ ...valid, security: 'ssl' }).success).toBe(false)
    expect(mailSettingsSchema.safeParse({ ...valid, fromAddress: 'pas-une-adresse' }).success).toBe(
      false,
    )
    expect(mailSettingsSchema.safeParse({ ...valid, fromName: 'A <b>' }).success).toBe(false)
    expect(mailSettingsSchema.safeParse({ ...valid, password: null }).success).toBe(true)
  })

  it("valide la connexion unique : l'émetteur est une adresse http ou https", () => {
    const valid = {
      issuer: 'https://gitlab.example.com',
      clientId: 'id',
      buttonLabel: 'GitLab',
      accessRequests: true,
    }

    expect(oidcSettingsSchema.safeParse(valid).success).toBe(true)
    expect(oidcSettingsSchema.safeParse({ ...valid, issuer: 'ftp://x.example.com' }).success).toBe(
      false,
    )
    expect(oidcSettingsSchema.safeParse({ ...valid, clientSecret: '' }).success).toBe(false)
  })
})
