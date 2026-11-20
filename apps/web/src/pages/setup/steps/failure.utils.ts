// -- Imports internes --
import { reasonOf, statusOf } from '@/services/api/error.utils'

/** Clé du texte d'un échec d'écriture des réglages : motif nommé, sinon la nature du statut. */
export type SettingsErrorKey =
  'locked' | 'encryption_key_missing' | 'secret_required' | 'address_taken' | 'invalid' | 'generic'

const NAMED: readonly SettingsErrorKey[] = [
  'locked',
  'encryption_key_missing',
  'secret_required',
  'address_taken',
]

/** Le texte vient toujours de l'interface : ni le message du serveur ni son corps ne sont repris. */
export const settingsErrorKey = (error: Error): SettingsErrorKey => {
  const reason: string | undefined = reasonOf(error)
  const named: SettingsErrorKey | undefined = NAMED.find(
    (known: SettingsErrorKey): boolean => known === reason,
  )
  if (named !== undefined) {
    return named
  }

  return statusOf(error) === 400 ? 'invalid' : 'generic'
}

/** Vrai quand le serveur répond 404 : le jeton d'installation est faux, expiré, ou l'installation est finie. */
export const isLinkRefused = (error: Error): boolean => statusOf(error) === 404
