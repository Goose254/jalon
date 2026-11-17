// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, type NavigateFunction } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CounterTabs } from '@/components/ui/molecules/navigation/CounterTabs'
import type { CounterTabItem } from '@/components/ui/molecules/types/navigation.types'
import type { ProjectTabsProps } from '@/pages/projects/project/project.types'
import classes from '@/pages/projects/shared/Projects.module.css'
import { PROJECT_TABS, projectPath } from '@/router/constants'

/** Onglets du projet, un par chemin, et le panneau de l'onglet courant : les réglages n'existent qu'avec le droit de les gérer. */
export const ProjectTabs = ({ project, children }: ProjectTabsProps): ReactElement => {
  const { t } = useTranslation('projects')
  const { pathname } = useLocation()
  const navigate: NavigateFunction = useNavigate()
  const segment: string = pathname.split('/')[3] ?? ''
  const active: string =
    segment === PROJECT_TABS.settings || segment === PROJECT_TABS.members ? segment : 'overview'

  const items: CounterTabItem[] = [
    { value: 'overview', label: t('tabs.overview') },
    ...(project.permissions.includes('project.settings.manage')
      ? [{ value: PROJECT_TABS.settings, label: t('tabs.settings') }]
      : []),
    { value: PROJECT_TABS.members, label: t('tabs.members') },
  ]

  return (
    <>
      <Box className={classes['tabs']}>
        <CounterTabs
          items={items}
          value={active}
          onChange={(value: string): void =>
            void navigate(
              projectPath(project.id, value === 'overview' ? PROJECT_TABS.overview : value),
            )
          }
        />
      </Box>
      <Box
        role="tabpanel"
        aria-label={items.find((item: CounterTabItem): boolean => item.value === active)?.label}
      >
        {children}
      </Box>
    </>
  )
}
