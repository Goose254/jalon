// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { SettingsSection } from '@/pages/projects/settings/settings.types'
import { SETTINGS_SECTIONS } from '@/pages/projects/settings/settingsSections.constants'
import type { Project } from '@/types/projects/projects.types'

/**
 * Sections des paramètres que la personne connectée peut ouvrir sur ce projet ; celle des invités seulement quand
 * `guestsOpen` dit que l'accès invité de l'instance est allumé.
 */
export const visibleSettingsSections = (
  project: Project,
  guestsOpen: boolean = false,
): SettingsSection[] =>
  SETTINGS_SECTIONS.filter(
    (section: SettingsSection): boolean =>
      (section.guestsOnly !== true || guestsOpen) &&
      (section.permission === undefined || project.permissions.includes(section.permission)) &&
      (section.anyPermission === undefined ||
        section.anyPermission.some((key: PermissionKey): boolean =>
          project.permissions.includes(key),
        )),
  )
