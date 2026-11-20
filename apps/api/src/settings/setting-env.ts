// -- Imports bibliothèques --
import type { MailSecurity, SecretSettingKey, SettingKey, SettingValues } from '@jalon/shared'

// -- Imports internes --
import type { Env } from '../config/env.js'

/** Ce que l'environnement du serveur impose : valeurs lisibles, secrets, et les clés verrouillées. */
export type EnvironmentSettings = {
  values: Partial<{ [K in keyof SettingValues]: SettingValues[K] | null }>
  secrets: Partial<Record<SecretSettingKey, string>>
  locked: ReadonlySet<SettingKey>
}

const SMTP_KEYS: readonly SettingKey[] = [
  'mail.host',
  'mail.port',
  'mail.security',
  'mail.user',
  'mail.password',
]
const FROM_KEYS: readonly SettingKey[] = ['mail.fromName', 'mail.fromAddress']
const OIDC_KEYS: readonly SettingKey[] = ['oidc.issuer', 'oidc.clientId', 'oidc.clientSecret']

const decode = (value: string): string => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** `Nom <adresse>` ou l'adresse seule. */
const parseSender = (raw: string): { name: string; address: string } => {
  const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(raw)

  return match === null
    ? { name: '', address: raw.trim() }
    : { name: (match[1] ?? '').trim(), address: (match[2] ?? '').trim() }
}

const smtpValues = (url: URL): EnvironmentSettings['values'] => {
  const secure = url.protocol === 'smtps:'
  const security: MailSecurity | null = secure
    ? 'tls'
    : url.searchParams.get('requireTLS') === 'true'
      ? 'starttls'
      : null

  return {
    'mail.host': url.hostname.replace(/^\[|\]$/g, ''),
    'mail.port': url.port === '' ? (secure ? 465 : 587) : Number(url.port),
    'mail.security': security,
    'mail.user': url.username === '' ? null : decode(url.username),
  }
}

/**
 * Lit ce que les variables d'environnement imposent. `fromPresent` dit si `MAIL_FROM` figure vraiment dans
 * l'environnement : la variable validée porte une valeur par défaut qui ne prouve rien.
 */
export const environmentSettings = (env: Env, fromPresent: boolean): EnvironmentSettings => {
  const values: EnvironmentSettings['values'] = {}
  const secrets: EnvironmentSettings['secrets'] = {}
  const locked = new Set<SettingKey>()

  if (env.SMTP_URL !== undefined) {
    const url = new URL(env.SMTP_URL)
    Object.assign(values, smtpValues(url))
    if (url.password !== '') {
      secrets['mail.password'] = decode(url.password)
    }
    SMTP_KEYS.forEach((key) => locked.add(key))
  }
  if (fromPresent) {
    const sender = parseSender(env.MAIL_FROM)
    values['mail.fromName'] = sender.name === '' ? null : sender.name
    values['mail.fromAddress'] = sender.address
    FROM_KEYS.forEach((key) => locked.add(key))
  }
  if (env.OIDC_ISSUER !== undefined) {
    values['oidc.issuer'] = env.OIDC_ISSUER
    values['oidc.clientId'] = env.OIDC_CLIENT_ID ?? null
    if (env.OIDC_CLIENT_SECRET !== undefined) {
      secrets['oidc.clientSecret'] = env.OIDC_CLIENT_SECRET
    }
    OIDC_KEYS.forEach((key) => locked.add(key))
  }

  return { values, secrets, locked }
}
