// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useOutletContext } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SubNav } from '@/components/ui/molecules/navigation/SubNav'
import type { SubNavItem } from '@/components/ui/molecules/types/navigation.types'
import { useGuestsOpen } from '@/hooks/guests/useGuestScope'
import projectClasses from '@/pages/projects/shared/Projects.module.css'
import { KnowledgeBaseNote } from '@/pages/spaces/settings/KnowledgeBaseNote'
import type { SpaceSettingsSection } from '@/pages/spaces/settings/settings.types'
import { visibleSpaceSections } from '@/pages/spaces/settings/spaceSettings.utils'
import type { SpaceContext } from '@/pages/spaces/shared/spaces.shared.types'
import { spaceSettingsPath } from '@/router/constants'

/** Zone des paramètres d'un espace autonome : navigation des sections visibles et la section courante. La base d'un projet renvoie au projet. */
export const SpaceSettingsArea = (): ReactElement => {
  const { t } = useTranslation('spaces')
  const context = useOutletContext<SpaceContext>()
  const { space } = context
  const guestsOpen: boolean = useGuestsOpen(
    { kind: 'space', id: space.id },
    space.projectId === null && space.permissions.includes('project.guests.manage'),
  )

  if (space.projectId !== null) {
    return <KnowledgeBaseNote space={space} />
  }
  const items: SubNavItem[] = visibleSpaceSections(space, guestsOpen).map(
    (section: SpaceSettingsSection): SubNavItem => ({
      value: section.value,
      label: t(section.labelKey),
      to: spaceSettingsPath(space.key, section.value),
    }),
  )

  return (
    <Box className={projectClasses['settingsLayout']}>
      <SubNav
        label={t('settings.nav.label')}
        items={items}
      />
      <Box className={projectClasses['settingsBody']}>
        <Outlet context={context} />
      </Box>
    </Box>
  )
}
