// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/projects/overview/Overview.module.css'
import type { OverviewTileProps, SprintTimeLeft } from '@/pages/projects/overview/overview.types'
import { sprintTimeLeft } from '@/pages/projects/overview/projectOverview.utils'
import { VersionProgress } from '@/pages/projects/releases/shared/VersionProgress'
import { PROJECT_TABS, projectPath } from '@/router/constants'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/** Le sprint actif : ses dates, le temps qui reste et son avancement ; sans sprint actif, le chemin du backlog. */
export const SprintTile = ({ projectId, overview }: OverviewTileProps): ReactElement => {
  const { t } = useTranslation('projects')
  const sprint = overview.sprint

  if (sprint === null) {
    return (
      <Card
        title={t('overview.dashboard.sprint.title')}
        action={
          <Link
            className={classes['tileLink']}
            to={projectPath(projectId, PROJECT_TABS.backlog)}
          >
            {t('overview.dashboard.sprint.backlog')}
          </Link>
        }
      >
        <Box className={classes['body']}>
          <p className={classes['note']}>{t('overview.dashboard.sprint.empty')}</p>
        </Box>
      </Card>
    )
  }
  const left: SprintTimeLeft = sprintTimeLeft(sprint.daysLeft)

  return (
    <Card
      title={t('overview.dashboard.sprint.title')}
      action={
        <Link
          className={classes['tileLink']}
          to={projectPath(projectId, PROJECT_TABS.board)}
        >
          {t('overview.dashboard.sprint.board')}
        </Link>
      }
    >
      <Box className={classes['body']}>
        <Box className={classes['meta']}>
          <p className={classes['headline']}>{sprint.name}</p>
          <span>
            {sprint.startDate !== null && sprint.endDate !== null
              ? t('overview.dashboard.sprint.dates', {
                  start: formatCalendarDate(sprint.startDate),
                  end: formatCalendarDate(sprint.endDate),
                })
              : t('overview.dashboard.sprint.noDates')}
          </span>
          <span>
            {left.kind === 'left' || left.kind === 'over'
              ? t(`overview.dashboard.sprint.${left.kind}`, { count: left.days })
              : t(`overview.dashboard.sprint.${left.kind}`)}
          </span>
        </Box>
        <VersionProgress totals={sprint.totals} />
      </Box>
    </Card>
  )
}
