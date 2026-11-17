// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useMembersQuery } from '@/hooks/projects/useProjectQueries'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import classes from '@/pages/projects/shared/Projects.module.css'
import { formatLongDate } from '@/utils/date.utils'

/** Aperçu : description, faits du projet, et un état vide honnête pour ce qui n'existe pas encore. */
export const ProjectOverviewTab = (): ReactElement => {
  const { t } = useTranslation('projects')
  const { project } = useProjectContext()
  const members = useMembersQuery(project.id)

  return (
    <Box className={classes['stack']}>
      <Card title={t('overview.description')}>
        <Box className={classes['cardBody']}>
          {project.description.trim() === '' ? (
            <p className={classes['note']}>{t('overview.noDescription')}</p>
          ) : (
            <p className={classes['text']}>{project.description}</p>
          )}
        </Box>
      </Card>
      <Card title={t('overview.facts')}>
        <Box className={classes['cardBody']}>
          <dl className={classes['facts']}>
            <dt>{t('overview.lead')}</dt>
            <dd>{project.lead?.displayName ?? t('overview.noLead')}</dd>
            <dt>{t('overview.category')}</dt>
            <dd>{project.category ?? t('overview.noCategory')}</dd>
            <dt>{t('overview.created')}</dt>
            <dd>{formatLongDate(project.createdAt)}</dd>
            {project.archivedAt !== null && (
              <>
                <dt>{t('overview.archived')}</dt>
                <dd>{formatLongDate(project.archivedAt)}</dd>
              </>
            )}
            <dt>{t('overview.members')}</dt>
            <dd>
              {members.data === undefined
                ? t('overview.membersUnknown')
                : t('overview.membersCount', { count: members.data.length })}
            </dd>
          </dl>
        </Box>
      </Card>
      <EmptyState
        title={t('overview.emptyTitle')}
        description={t('overview.emptyText')}
      />
    </Box>
  )
}
