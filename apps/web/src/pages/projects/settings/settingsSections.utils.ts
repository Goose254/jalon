// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { SettingsSection } from '@/pages/projects/settings/settings.types'
import { SETTINGS_SECTIONS } from '@/pages/projects/settings/settingsSections.constants'
import type { Project } from '@/types/projects/projects.types'

/** Sections des paramètres que la personne connectée peut ouvrir sur ce projet. */
export const visibleSettingsSections = (project: Project): SettingsSection[] =>
  SETTINGS_SECTIONS.filter(
    (section: SettingsSection): boolean =>
      (section.permission === undefined || project.permissions.includes(section.permission)) &&
      (section.anyPermission === undefined ||
        section.anyPermission.some((key: PermissionKey): boolean =>
          project.permissions.includes(key),
        )),
  )
