// -- Imports internes --
import type { SpaceSettingsSection } from '@/pages/spaces/settings/settings.types'
import { SPACE_SETTINGS_SECTIONS } from '@/pages/spaces/settings/spaceSettings.constants'
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Sections des paramètres que la personne connectée peut ouvrir sur cet espace ; les invités si l'instance les accepte. */
export const visibleSpaceSections = (
  space: SpaceView,
  guestsOpen: boolean = false,
): SpaceSettingsSection[] =>
  SPACE_SETTINGS_SECTIONS.filter(
    (section: SpaceSettingsSection): boolean =>
      (section.guestsOnly !== true || guestsOpen) &&
      (section.permission === undefined || space.permissions.includes(section.permission)),
  )
