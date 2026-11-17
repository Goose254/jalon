// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useRoadmapQuery } from '@/hooks/releases/useReleaseQueries'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import shared from '@/pages/projects/releases/shared/Releases.module.css'
import { RoadmapView } from '@/pages/projects/roadmap/RoadmapView'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'

/** Onglet de la feuille de route : lit les epics et les versions, et montre la ligne de temps ou, sans rien, un état vide. */
export const ProjectRoadmapTab = (): ReactElement => {
  const { t } = useTranslation('releases')
  const { project } = useProjectContext()
  const roadmap = useRoadmapQuery(project.id)

  let content: ReactElement
  if (roadmap.isError) {
    content = (
      <ProjectFailure
        error={roadmap.error}
        onRetry={(): void => void roadmap.refetch()}
      />
    )
  } else if (roadmap.data === undefined) {
    content = <TableSkeleton />
  } else if (roadmap.data.epics.length === 0 && roadmap.data.versions.length === 0) {
    content = (
      <EmptyState
        title={t('roadmap.empty.title')}
        description={t('roadmap.empty.text')}
      />
    )
  } else {
    content = (
      <RoadmapView
        projectId={project.id}
        roadmap={roadmap.data}
      />
    )
  }

  return (
    <>
      <Box className={shared['head']}>
        <Box>
          <SectionTitle level={2}>{t('roadmap.title')}</SectionTitle>
          <p className={shared['headSub']}>{t('roadmap.subtitle')}</p>
        </Box>
      </Box>
      {content}
    </>
  )
}
