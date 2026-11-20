// -- Imports bibliothèques --
import type { EnvironmentView, SettingsView } from '@jalon/shared'

// -- Imports internes --
import type { SettingsMutations } from '@/hooks/settings/types'

/** Propriétés d'une section qui s'enregistre seule */
export type SettingsSectionProps<K extends 'general' | 'mail' | 'sso'> = {
  /** Valeurs lues de la section */
  view: SettingsView[K]
  /** Écritures et essais */
  mutations: SettingsMutations
}

/** Propriétés de la section de l'environnement */
export type EnvironmentSectionProps = {
  /** Valeurs de l'environnement, en lecture seule */
  view: EnvironmentView
}

/** Propriétés de la pastille de verrou */
export type LockBadgeProps = {
  /** Détermine si la pastille est affichée */
  locked: boolean
}
