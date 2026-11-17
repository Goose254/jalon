// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import classes from '@/pages/projects/board/Board.module.css'
import type { SprintBannerProps } from '@/pages/projects/board/board.types'
import { PROJECT_TABS, projectPath } from '@/router/constants'
import { formatLongDate } from '@/utils/date.utils'

/** Avec les sprints, l'en-tête du tableau : le sprint actif, ses dates et son avancement, ou l'absence de sprint actif. */
export const SprintBanner = ({
  board,
  projectId,
  canManage,
}: SprintBannerProps): ReactElement | null => {
  const { t } = useTranslation('planning')

  if (!board.sprintsEnabled) {
    return null
  }
  const sprint = board.sprint
  if (sprint === null) {
    return (
      <InlineAlert tone="info">
        {t('board.sprint.none')}{' '}
        {canManage && (
          <Link to={projectPath(projectId, PROJECT_TABS.backlog)}>
            {t('board.sprint.toBacklog')}
          </Link>
        )}
      </InlineAlert>
    )
  }
  const { issues, doneIssues } = sprint.totals
  const percent: number = issues === 0 ? 0 : Math.round((doneIssues / issues) * 100)

  return (
    <Box
      className={classes['sprint']}
      role="group"
      aria-label={t('board.sprint.label')}
    >
      <h2 className={classes['sprintName']}>{sprint.name}</h2>
      {sprint.startDate !== null && sprint.endDate !== null && (
        <span className={classes['sprintMeta']}>
          {t('board.sprint.dates', {
            start: formatLongDate(sprint.startDate),
            end: formatLongDate(sprint.endDate),
          })}
        </span>
      )}
      <Box className={classes['progress']}>
        <Box
          className={classes['progressTrack']}
          role="progressbar"
          aria-label={t('board.sprint.progress')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <Box
            className={classes['progressFill']}
            style={{ width: `${percent}%` }}
          />
        </Box>
        <span>
          {t('board.sprint.done', { count: doneIssues, done: doneIssues, total: issues })}
        </span>
      </Box>
    </Box>
  )
}
