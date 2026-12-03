// -- Imports internes --
import type { AccountPreferences } from '@/types/account/profile.types'

/** Propriétés d'une carte de préférences */
export type PreferencesCardProps = {
  /** Préférences d'affichage actuelles du compte */
  preferences: AccountPreferences
  /** Enregistre un changement partiel ; chaque choix part dès qu'il est fait */
  onChange: (change: Partial<AccountPreferences>) => void
}
