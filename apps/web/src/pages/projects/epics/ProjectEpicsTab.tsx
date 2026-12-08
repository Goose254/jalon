// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useEpicProgressQuery } from '@/hooks/releases/useReleaseQueries'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { EpicsTable } from '@/pages/projects/epics/EpicsTable'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import shared from '@/pages/projects/releases/shared/Releases.module.css'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import projectClasses from '@/pages/projects/shared/Projects.module.css'

/**
 * Onglet des epics : le titre, le statut, le responsable, les dates et l'avancement de chacun ; une ligne ouvre l'epic.
 * Qui peut modifier des tickets y change aussi leur couleur ; le serveur juge chaque epic.
 */
export const ProjectEpicsTab = (): ReactElement => {
  const { t } = useTranslation('releases')
  const { project } = useProjectContext()
  const epics = useEpicProgressQuery(project.id)

  let content: ReactElement
  if (epics.isError) {
    content = (
      <ProjectFailure
        error={epics.error}
        onRetry={(): void => void epics.refetch()}
      />
    )
  } else if (epics.data === undefined) {
    content = <TableSkeleton />
  } else if (epics.data.epics.length === 0) {
    content = (
      <EmptyState
        title={t('epics.empty.title')}
        description={t('epics.empty.text')}
      />
    )
  } else {
    content = (
      <>
        <EpicsTable
          projectId={project.id}
          epics={epics.data.epics}
          caption={t('epics.caption')}
          colorEditable={
            project.permissions.includes('issue.edit.any') ||
            project.permissions.includes('issue.edit.own')
          }
        />
        {epics.data.beyond > 0 && (
          <p className={projectClasses['foot']}>
            {t('epics.beyond', { count: epics.data.beyond })}
          </p>
        )}
      </>
    )
  }

  return (
    <>
      <Box className={shared['head']}>
        <Box>
          <SectionTitle level={2}>{t('epics.title')}</SectionTitle>
          <p className={shared['headSub']}>{t('epics.subtitle')}</p>
        </Box>
      </Box>
      {content}
    </>
  )
}
