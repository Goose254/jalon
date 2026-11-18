// -- Imports internes --
import type { SpaceSettingsSection } from '@/pages/spaces/settings/settings.types'
import { SPACE_SETTINGS_SECTIONS } from '@/pages/spaces/settings/spaceSettings.constants'
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Sections des paramètres que la personne connectée peut ouvrir sur cet espace. */
export const visibleSpaceSections = (space: SpaceView): SpaceSettingsSection[] =>
  SPACE_SETTINGS_SECTIONS.filter(
    (section: SpaceSettingsSection): boolean =>
      section.permission === undefined || space.permissions.includes(section.permission),
  )
