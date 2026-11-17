// -- Imports bibliothèques --
import { useEffect, useRef, type ReactElement } from 'react'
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
  const { t: tSettings } = useTranslation('projectSettings')
  const { t: tPlanning } = useTranslation('planning')
  const { t: tReleases } = useTranslation('releases')
  const { pathname } = useLocation()
  const navigate: NavigateFunction = useNavigate()
  const segment: string = pathname.split('/')[3] ?? PROJECT_TABS.tickets

  const items: CounterTabItem[] = [
    { value: PROJECT_TABS.tickets, label: t('tabs.tickets') },
    { value: PROJECT_TABS.board, label: tPlanning('tabs.board') },
    { value: PROJECT_TABS.backlog, label: tPlanning('tabs.backlog') },
    { value: PROJECT_TABS.versions, label: tReleases('tabs.versions') },
    { value: PROJECT_TABS.epics, label: tReleases('tabs.epics') },
    { value: PROJECT_TABS.roadmap, label: tReleases('tabs.roadmap') },
    { value: PROJECT_TABS.overview, label: t('tabs.overview') },
    ...(project.permissions.includes('project.settings.manage')
      ? [{ value: PROJECT_TABS.settings, label: t('tabs.settings') }]
      : []),
    { value: PROJECT_TABS.members, label: t('tabs.members') },
    ...(project.permissions.includes('project.workflow.manage')
      ? [{ value: PROJECT_TABS.workflow, label: tSettings('tabs.workflow') }]
      : []),
    ...(project.permissions.includes('project.fields.manage')
      ? [{ value: PROJECT_TABS.fields, label: tSettings('tabs.fields') }]
      : []),
  ]

  const active: string = items.some((item: CounterTabItem): boolean => item.value === segment)
    ? segment
    : PROJECT_TABS.tickets
  const bar = useRef<HTMLDivElement>(null)

  // L'onglet courant reste visible quand la barre défile.
  useEffect((): void => {
    bar.current
      ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [active])

  return (
    <>
      <Box
        ref={bar}
        className={classes['tabs']}
      >
        <CounterTabs
          items={items}
          value={active}
          onChange={(value: string): void => void navigate(projectPath(project.id, value))}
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
