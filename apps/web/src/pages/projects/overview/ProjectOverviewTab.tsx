// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { useProjectPeople } from '@/hooks/issues/useProjectPeople'
import { useMembersQuery } from '@/hooks/projects/useProjectQueries'
import { ActivityFeed } from '@/pages/overview/activity/ActivityFeed'
import classes from '@/pages/projects/overview/Overview.module.css'
import { OverviewDashboard } from '@/pages/projects/overview/OverviewDashboard'
import { OverviewHeader } from '@/pages/projects/overview/OverviewHeader'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'

/** Aperçu : les faits et la description, le tableau de bord du projet, puis son activité. */
export const ProjectOverviewTab = (): ReactElement => {
  const { t } = useTranslation('projects')
  const { project } = useProjectContext()
  const members = useMembersQuery(project.id)
  const { people } = useProjectPeople(project.id)

  return (
    <Box className={classes['page']}>
      <OverviewHeader
        project={project}
        members={members.data?.length ?? null}
      />
      <OverviewDashboard
        projectId={project.id}
        canCreate={project.permissions.includes('issue.create') && project.archivedAt === null}
      />
      <Card title={t('overview.activity')}>
        <Box className={classes['body']}>
          <ActivityFeed
            projectId={project.id}
            people={people}
          />
        </Box>
      </Card>
    </Box>
  )
}
