// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate } from 'react-router'
import type { ProjectEntryTab } from '@jalon/shared'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useReportsIndexQuery } from '@/hooks/overview/useReportQueries'
import { useSession } from '@/hooks/useSession'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { visibleSettingsSections } from '@/pages/projects/settings/settingsSections.utils'
import { entryTabSegment, visibleProjectTabs } from '@/utils/projectTabs.utils'

/**
 * Adresse nue d'un projet : ouvre l'onglet choisi dans les préférences, ou le premier onglet de la barre quand celui-là
 * n'existe pas ici. L'onglet des rapports n'existe qu'une fois leur index lu : l'entrée l'attend quand c'est le choix.
 */
export const ProjectEntry = (): ReactElement => {
  const { project } = useProjectContext()
  const preferred: ProjectEntryTab | undefined = useSession().data?.preferences?.projectEntryTab
  const reports = useReportsIndexQuery(project.id)

  if (preferred === 'reports' && reports.isPending) {
    return <LoadingState variant="page" />
  }

  return (
    <Navigate
      to={entryTabSegment(
        preferred,
        visibleProjectTabs({
          reports: reports.data?.available === true,
          settings: visibleSettingsSections(project).length > 0,
        }),
      )}
      replace
    />
  )
}
