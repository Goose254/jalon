// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SubNav } from '@/components/ui/molecules/navigation/SubNav'
import type { SubNavItem } from '@/components/ui/molecules/types/navigation.types'
import { useGuestsOpen } from '@/hooks/guests/useGuestScope'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import type { SettingsSection } from '@/pages/projects/settings/settings.types'
import { visibleSettingsSections } from '@/pages/projects/settings/settingsSections.utils'
import classes from '@/pages/projects/shared/Projects.module.css'
import { projectSettingsPath } from '@/router/constants'

/** Zone des paramètres : navigation verticale des sections visibles pour la personne, et la section courante. */
export const ProjectSettingsArea = (): ReactElement => {
  const { t } = useTranslation('projects')
  const context = useProjectContext()
  const { project } = context
  const guestsOpen: boolean = useGuestsOpen(
    { kind: 'project', id: project.id },
    project.permissions.includes('project.guests.manage'),
  )
  const items: SubNavItem[] = visibleSettingsSections(project, guestsOpen).map(
    (section: SettingsSection): SubNavItem => ({
      value: section.value,
      label: t(section.labelKey),
      to: projectSettingsPath(project.id, section.value),
    }),
  )

  return (
    <Box className={classes['settingsLayout']}>
      <SubNav
        label={t('settingsNav.label')}
        items={items}
      />
      <Box className={classes['settingsBody']}>
        <Outlet context={context} />
      </Box>
    </Box>
  )
}
