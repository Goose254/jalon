// -- Imports bibliothèques --
import type { ReactElement, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatTile } from '@/components/ui/atoms/feedback/StatTile'
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/projects/overview/Overview.module.css'
import type { OverviewTileProps } from '@/pages/projects/overview/overview.types'
import {
  dueSoonTicketsPath,
  overdueTicketsPath,
  SOON_DAYS,
} from '@/pages/projects/overview/projectOverview.utils'
import { ticketPath } from '@/router/constants'
import type { OverviewDueIssue } from '@/types/overview/projectOverview.types'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/** Les échéances : en retard et proches, chacune menant à sa liste, puis les premiers tickets par échéance. */
export const DueTile = ({ projectId, overview }: OverviewTileProps): ReactElement => {
  const { t } = useTranslation('projects')
  const { due, today } = overview
  // Un compte nul ne mène nulle part : il n'y a rien à lister.
  const figure = (count: number, to: string, label: string): ReactNode =>
    count === 0 ? (
      count
    ) : (
      <Link
        className={classes['figureLink']}
        to={to}
        aria-label={label}
      >
        {count}
      </Link>
    )

  return (
    <Card title={t('overview.dashboard.due.title')}>
      <Box className={classes['body']}>
        <Box className={classes['stats']}>
          <StatTile
            label={t('overview.dashboard.due.overdue')}
            value={figure(
              due.overdue,
              overdueTicketsPath(projectId, today),
              t('overview.dashboard.due.overdueLink', { count: due.overdue }),
            )}
            tone={due.overdue > 0 ? 'danger' : undefined}
          />
          <StatTile
            label={t('overview.dashboard.due.soon', { days: SOON_DAYS })}
            value={figure(
              due.soon,
              dueSoonTicketsPath(projectId, today),
              t('overview.dashboard.due.soonLink', { count: due.soon, days: SOON_DAYS }),
            )}
            tone={due.soon > 0 ? 'warn' : undefined}
          />
        </Box>
        {due.issues.length === 0 ? (
          <p className={classes['note']}>{t('overview.dashboard.due.empty')}</p>
        ) : (
          <ul
            className={classes['list']}
            aria-label={t('overview.dashboard.due.list')}
          >
            {due.issues.map((issue: OverviewDueIssue): ReactElement => (
              <li
                key={issue.id}
                className={classes['dueRow']}
              >
                <Link
                  className={classes['dueTitle']}
                  to={ticketPath(projectId, issue.number)}
                >
                  <span className={classes['dueKey']}>{issue.key}</span>
                  {issue.title}
                </Link>
                <span
                  className={classes['dueDate']}
                  data-overdue={issue.overdue ? '' : undefined}
                >
                  {t(issue.overdue ? 'overview.dashboard.due.late' : 'overview.dashboard.due.on', {
                    date: formatCalendarDate(issue.dueDate),
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Box>
    </Card>
  )
}
