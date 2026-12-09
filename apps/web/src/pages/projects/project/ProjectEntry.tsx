// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate } from 'react-router'
import type { ProjectEntryPreference, ProjectEntryTab } from '@jalon/shared'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useReportsIndexQuery } from '@/hooks/overview/useReportQueries'
import { useSession } from '@/hooks/useSession'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { visibleSettingsSections } from '@/pages/projects/settings/settingsSections.utils'
import { entryTabSegment, visibleProjectTabs, wantedEntryTab } from '@/utils/projectTabs.utils'

/**
 * Adresse nue d'un projet : ouvre l'onglet choisi dans les préférences, ou celui du projet quand la personne le suit,
 * ou le premier onglet de la barre quand celui-là n'existe pas ici. L'onglet des rapports n'existe qu'une fois leur
 * index lu : l'entrée l'attend quand c'est l'onglet voulu.
 */
export const ProjectEntry = (): ReactElement => {
  const { project } = useProjectContext()
  const preferred: ProjectEntryPreference | undefined =
    useSession().data?.preferences?.projectEntryTab
  const wanted: ProjectEntryTab = wantedEntryTab(preferred, project.entryTab)
  const reports = useReportsIndexQuery(project.id)

  if (wanted === 'reports' && reports.isPending) {
    return <LoadingState variant="page" />
  }

  return (
    <Navigate
      to={entryTabSegment(
        wanted,
        visibleProjectTabs({
          reports: reports.data?.available === true,
          settings: visibleSettingsSections(project).length > 0,
        }),
      )}
      replace
    />
  )
}
