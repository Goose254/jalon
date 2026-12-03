// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/home/Home.module.css'
import type { SprintsBlockProps } from '@/pages/home/home.types'
import { PROJECT_TABS, projectPath } from '@/router/constants'
import type { HomeSprint } from '@/types/overview/home.types'
import { formatShortDate } from '@/utils/date.utils'

/** Sprints actifs des projets lus : le nom, les dates, et l'avancement en tickets terminés sur le total. */
export const SprintsBlock = ({ sprints }: SprintsBlockProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <Card title={t('home.sprints.title')}>
      <Box className={classes['body']}>
        {sprints.length === 0 ? (
          <Box className={classes['help']}>
            <p className={classes['empty']}>{t('home.sprints.empty')}</p>
            <p className={classes['note']}>{t('home.sprints.emptyHint')}</p>
          </Box>
        ) : (
          sprints.map((sprint: HomeSprint): ReactElement => (
            <Box
              key={sprint.id}
              className={classes['sprint']}
            >
              <Box className={classes['sprintHead']}>
                <Link to={projectPath(sprint.projectId, PROJECT_TABS.board)}>
                  {`${sprint.projectKey} - ${sprint.name}`}
                </Link>
                {sprint.endDate !== null && (
                  <span className={classes['meta']}>
                    {t('home.sprints.until', { date: formatShortDate(sprint.endDate) })}
                  </span>
                )}
              </Box>
              <progress
                className={classes['progress']}
                max={Math.max(1, sprint.totals.issues)}
                value={sprint.totals.doneIssues}
                aria-label={t('home.sprints.progressLabel', { name: sprint.name })}
              />
              <span className={classes['meta']}>
                {t('home.sprints.progress', {
                  done: sprint.totals.doneIssues,
                  total: sprint.totals.issues,
                  points: sprint.totals.donePoints,
                  totalPoints: sprint.totals.points,
                })}
              </span>
            </Box>
          ))
        )}
      </Box>
    </Card>
  )
}
