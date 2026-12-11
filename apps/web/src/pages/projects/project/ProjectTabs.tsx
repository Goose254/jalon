// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, type NavigateFunction } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CounterTabs } from '@/components/ui/molecules/navigation/CounterTabs'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { CounterTabItem } from '@/components/ui/molecules/types/navigation.types'
import { useReportsIndexQuery } from '@/hooks/overview/useReportQueries'
import { useProjectTabLabel } from '@/hooks/projects/useProjectTabLabel'
import type { ProjectTabsProps } from '@/pages/projects/project/project.types'
import { visibleSettingsSections } from '@/pages/projects/settings/settingsSections.utils'
import classes from '@/pages/projects/shared/Projects.module.css'
import { PROJECT_TABS, projectPath } from '@/router/constants'
import { MOTION_CLASS } from '@/theme/motion'
import { projectTabSegment, visibleProjectTabs } from '@/utils/projectTabs.utils'

/** Sections regroupées sous l'onglet « Planification », dans l'ordre de leur sélecteur. */
const PLANNING_SECTIONS: readonly string[] = [
  PROJECT_TABS.versions,
  PROJECT_TABS.epics,
  PROJECT_TABS.roadmap,
  PROJECT_TABS.calendar,
]

/**
 * Onglets du projet, un par chemin, et le panneau de l'onglet courant. L'onglet « Paramètres » regroupe les
 * réglages, les membres, le workflow et les champs : il n'existe que si au moins une de ces sections est ouverte
 * à la personne. Les versions, les epics, la feuille de route et le calendrier vivent sous « Planification », avec un sélecteur
 * au-dessus de leur contenu ; leurs adresses ne changent pas. Ajouter un onglet tient en une ligne de `visibleProjectTabs`. Quand l'en-tête est réduit (`compact`), la clé et le nom
 * du projet passent en petit à gauche des onglets, sur la même ligne.
 */
export const ProjectTabs = ({
  project,
  children,
  compact = false,
}: ProjectTabsProps): ReactElement => {
  const { t: tReleases } = useTranslation('releases')
  const tabLabel: (tab: string) => string = useProjectTabLabel()
  const reports = useReportsIndexQuery(project.id)
  const { pathname } = useLocation()
  const navigate: NavigateFunction = useNavigate()
  // Vide sur l'adresse nue du projet : aucun onglet n'est actif le temps que l'entrée ouvre le sien.
  const segment: string = pathname.split('/')[3] ?? ''

  const items: CounterTabItem[] = visibleProjectTabs({
    reports: reports.data?.available === true,
    settings: visibleSettingsSections(project).length > 0,
  }).map((value: string): CounterTabItem => ({ value, label: tabLabel(value) }))

  const planning: boolean = PLANNING_SECTIONS.includes(segment)
  const tab: string = planning ? PROJECT_TABS.planning : segment
  const active: string =
    segment === '' || items.some((item: CounterTabItem): boolean => item.value === tab)
      ? tab
      : PROJECT_TABS.tickets

  return (
    <>
      <Box
        className={classes['tabs']}
        data-compact={compact ? '' : undefined}
      >
        <span
          className={classes['compactName']}
          data-compact={compact ? '' : undefined}
        >
          <span className={classes['keyCell']}>{project.key}</span>
          <span className={classes['compactTitle']}>{project.name}</span>
        </span>
        <Box className={classes['tabsGrow']}>
          <CounterTabs
            items={items}
            value={active}
            onChange={(value: string): void =>
              void navigate(projectPath(project.id, projectTabSegment(value)))
            }
          />
        </Box>
      </Box>
      <Box
        key={active}
        role="tabpanel"
        aria-label={items.find((item: CounterTabItem): boolean => item.value === active)?.label}
        className={[
          MOTION_CLASS.fade,
          active === PROJECT_TABS.documents ? classes['tabPanelFill'] : '',
        ].join(' ')}
      >
        {planning && (
          <Box className={classes['planningNav']}>
            <SegmentedFilter
              label={tReleases('tabs.planningSections')}
              value={segment}
              options={[
                { value: PROJECT_TABS.versions, label: tReleases('tabs.versions') },
                { value: PROJECT_TABS.epics, label: tReleases('tabs.epics') },
                { value: PROJECT_TABS.roadmap, label: tReleases('tabs.roadmap') },
                { value: PROJECT_TABS.calendar, label: tReleases('tabs.calendar') },
              ]}
              onChange={(value: string): void => void navigate(projectPath(project.id, value))}
            />
          </Box>
        )}
        {children}
      </Box>
    </>
  )
}
