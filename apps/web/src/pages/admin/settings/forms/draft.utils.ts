// -- Imports bibliothèques --
import { MAIL_SECURITIES } from '@jalon/shared'
import type { DateFormat, MailSecurity, MailSettingsInput, SettingsView } from '@jalon/shared'

// -- Imports internes --
import type { GeneralDraft, MailDraft } from '@/pages/admin/settings/forms/types'
import { formatLocale } from '@/utils/locale.utils'

/** Port proposé selon le chiffrement choisi. */
export const DEFAULT_PORTS: Record<MailSecurity, string> = {
  none: '25',
  starttls: '587',
  tls: '465',
}

/** Brouillon vide du courrier, prêt à saisir. */
export const emptyMailDraft = (): MailDraft => ({
  host: '',
  port: DEFAULT_PORTS.starttls,
  security: 'starttls',
  user: '',
  password: '',
  fromName: '',
  fromAddress: '',
})

/** Brouillon du courrier d'après les réglages lus ; le mot de passe reste vide. */
export const mailDraftFrom = (mail: SettingsView['mail']): MailDraft => ({
  host: mail.host.value ?? '',
  port: mail.port.value === null ? DEFAULT_PORTS.starttls : String(mail.port.value),
  security: mail.security.value ?? 'starttls',
  user: mail.user.value ?? '',
  password: '',
  fromName: mail.fromName.value ?? '',
  fromAddress: mail.fromAddress.value ?? '',
})

/** Brouillon général d'après les réglages lus. */
export const generalDraftFrom = (general: SettingsView['general']): GeneralDraft => ({
  name: general.name.value,
  timezone: general.timezone.value,
  dateFormat: general.dateFormat.value,
  language: general.language.value,
})

/** Vrai quand le chiffrement saisi est un des trois modes connus. */
export const isMailSecurity = (value: string): value is MailSecurity =>
  (MAIL_SECURITIES as readonly string[]).includes(value)

/** Champs obligatoires qui manquent au brouillon du courrier. */
export const missingMailFields = (draft: MailDraft): (keyof MailDraft)[] => {
  const missing: (keyof MailDraft)[] = []
  if (draft.host.trim() === '') {
    missing.push('host')
  }
  if (!Number.isInteger(Number(draft.port)) || Number(draft.port) < 1) {
    missing.push('port')
  }
  if (draft.fromAddress.trim() === '') {
    missing.push('fromAddress')
  }

  return missing
}

/** Corps de l'écriture du courrier ; un mot de passe vide n'est pas envoyé, il garde celui qui est enregistré. */
export const toMailInput = (draft: MailDraft): MailSettingsInput => ({
  host: draft.host.trim(),
  port: Number(draft.port),
  security: draft.security,
  user: draft.user.trim() === '' ? null : draft.user.trim(),
  ...(draft.password === '' ? {} : { password: draft.password }),
  fromName: draft.fromName.trim(),
  fromAddress: draft.fromAddress.trim(),
})

/** Fuseaux horaires proposés : ceux que le navigateur connaît, plus le fuseau courant s'il n'y figure pas. */
export const timezoneOptions = (current: string): string[] => {
  const known: string[] = Intl.supportedValuesOf('timeZone')

  return known.includes(current) ? known : [current, ...known]
}

/** La même date dans le fuseau et le format choisis, pour que le choix se lise. */
export const sampleDate = (timeZone: string, dateFormat: DateFormat, at: Date): string => {
  try {
    return new Intl.DateTimeFormat(formatLocale(), {
      dateStyle: dateFormat,
      timeStyle: 'short',
      timeZone,
    }).format(at)
  } catch {
    return ''
  }
}
