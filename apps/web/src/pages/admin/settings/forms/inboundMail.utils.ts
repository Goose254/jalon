// -- Imports bibliothèques --
import type {
  InboundMailSettingsInput,
  InboundMailSettingsView,
  MailInSecurity,
} from '@jalon/shared'
import { MAIL_IN_LOCAL_MAX } from '@jalon/shared'

// -- Imports internes --
import type { InboundMailDraft, InboundMailMissing } from '@/pages/admin/settings/forms/types'

/** Port habituel de chaque mode de chiffrement d'IMAP. */
export const IMAP_PORTS: Record<MailInSecurity, string> = { tls: '993', starttls: '143' }

/** Brouillon d'après la section lue ; le mot de passe reste vide. */
export const inboundDraftFrom = (view: InboundMailSettingsView): InboundMailDraft => ({
  enabled: view.enabled.value,
  host: view.host.value ?? '',
  port: String(view.port.value),
  security: view.security.value,
  user: view.user.value ?? '',
  password: '',
  folder: view.folder.value,
  address: view.address.value ?? '',
  authservId: view.authservId.value ?? '',
  intervalMinutes: String(view.intervalMinutes.value),
  afterProcessing: view.afterProcessing.value,
  processedFolder: view.processedFolder.value,
})

const isWhole = (value: string, min: number, max: number): boolean => {
  const number: number = Number(value)

  return Number.isInteger(number) && number >= min && number <= max
}

/** Champs requis vides ou hors bornes ; l'adresse de base n'a ni étiquette ni partie locale trop longue. */
export const missingInboundFields = (draft: InboundMailDraft): InboundMailMissing[] => {
  const local: string = draft.address.trim().split('@')[0] ?? ''
  const checks: [InboundMailMissing, boolean][] = [
    ['host', draft.host.trim() !== ''],
    ['port', isWhole(draft.port, 1, 65535)],
    ['user', draft.user.trim() !== ''],
    [
      'address',
      /^[^\s@+]+@[^\s@]+\.[^\s@]+$/.test(draft.address.trim()) && local.length <= MAIL_IN_LOCAL_MAX,
    ],
    ['authservId', /^[A-Za-z0-9._-]+$/.test(draft.authservId.trim())],
    ['interval', isWhole(draft.intervalMinutes, 1, 15)],
  ]

  return checks
    .filter(([, valid]: [InboundMailMissing, boolean]): boolean => !valid)
    .map(([key]: [InboundMailMissing, boolean]): InboundMailMissing => key)
}

/** Corps de l'écriture ; un mot de passe vide n'est pas envoyé, il garde celui qui est enregistré. */
export const toInboundInput = (draft: InboundMailDraft): InboundMailSettingsInput => ({
  enabled: draft.enabled,
  host: draft.host.trim(),
  port: Number(draft.port),
  security: draft.security,
  user: draft.user.trim(),
  ...(draft.password === '' ? {} : { password: draft.password }),
  folder: draft.folder.trim(),
  address: draft.address.trim(),
  authservId: draft.authservId.trim(),
  intervalMinutes: Number(draft.intervalMinutes),
  afterProcessing: draft.afterProcessing,
  processedFolder: draft.processedFolder.trim(),
})
