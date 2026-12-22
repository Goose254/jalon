// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { Project } from '@/types/projects/projects.types'

/** Propriétés du formulaire des réglages */
export type SettingsFormProps = {
  project: Project
}

/** Propriétés de la carte d'archivage */
export type ArchiveCardProps = {
  project: Project
}

/** Section de la zone des paramètres d'un projet */
export type SettingsSection = {
  /** Segment d'adresse de la section */
  value: string
  /** Clé de traduction du libellé */
  labelKey:
    | 'settingsNav.general'
    | 'settingsNav.members'
    | 'settingsNav.workflow'
    | 'settingsNav.fields'
    | 'settingsNav.templates'
    | 'settingsNav.mail'
    | 'settingsNav.automation'
    | 'settingsNav.recurrences'
    | 'settingsNav.gitlab'
    | 'settingsNav.webhooks'
    | 'settingsNav.guests'
  /** Permission de projet qui ouvre la section ; absente, tout membre la lit */
  permission?: PermissionKey
  /** Permissions dont une seule suffit à ouvrir la section ; elle s'ajoute à `permission` */
  anyPermission?: readonly PermissionKey[]
  /** Section des invités : cachée tant que l'accès invité de l'instance est éteint */
  guestsOnly?: true
}
