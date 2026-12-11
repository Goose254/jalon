// -- Imports bibliothèques --
import type { TFunction } from 'i18next'

// -- Imports internes --
import { reasonOf } from '@/services/api/error.utils'

const KNOWN: readonly string[] = [
  'time_date_future',
  'time_entry_locked',
  'time_tracking_disabled',
  'issue_archived',
]

/** Texte d'un refus du suivi du temps : le motif du serveur quand il est connu, un texte générique sinon. */
export const timeErrorText = (t: TFunction<'tickets'>, error: Error): string => {
  const reason: string | undefined = reasonOf(error)

  return reason !== undefined && KNOWN.includes(reason)
    ? t(`time.errors.${reason as 'time_date_future'}`)
    : t('time.errors.generic')
}
