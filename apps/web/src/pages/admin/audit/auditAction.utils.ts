// -- Imports internes --
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'

/** Clé de traduction d'une action : les points deviennent des soulignés (`auth.logout` donne `auth_logout`). */
export const actionTranslationKey = (action: string): string => action.replaceAll('.', '_')

/** Règles de ton, de la plus spécifique à la plus générale : la première qui reconnaît l'action l'emporte. */
const TONE_RULES: readonly [RegExp, StatusTone][] = [
  [/failure$/, 'danger'],
  [/(success|confirmed|approve|activated|password_set|reset_completed|reactivate|added)$/, 'ok'],
  [/(revoke|revoked|revoked_others|deactivate|removed|refuse|admin_change)$/, 'warn'],
  [/^invitation\./, 'info'],
]

/** Ton de la pastille d'une action : échec, succès, retrait ou invitation ; neutre pour le reste. */
export const actionTone = (action: string): StatusTone =>
  TONE_RULES.find(([pattern]: [RegExp, StatusTone]): boolean => pattern.test(action))?.[1] ??
  'neutral'

/** Longueur de l'identifiant abrégé affiché dans la colonne « Cible ». */
export const SHORT_ID_LENGTH: number = 8
