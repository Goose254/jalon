// -- Imports internes --
import type { SpaceSettingsSection } from '@/pages/spaces/settings/settings.types'
import { SPACE_SETTINGS } from '@/router/constants'

/** Sections de la zone des paramètres d'un espace autonome, dans l'ordre de la navigation. */
export const SPACE_SETTINGS_SECTIONS: readonly SpaceSettingsSection[] = [
  {
    value: SPACE_SETTINGS.general,
    labelKey: 'settings.nav.general',
    permission: 'space.settings.manage',
  },
  { value: SPACE_SETTINGS.members, labelKey: 'settings.nav.members' },
  {
    value: SPACE_SETTINGS.guests,
    labelKey: 'settings.nav.guests',
    permission: 'project.guests.manage',
    guestsOnly: true,
  },
]
