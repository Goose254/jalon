// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/projects/overview/Overview.module.css'
import type { OverviewTileProps } from '@/pages/projects/overview/overview.types'
import { stalledTicketsPath } from '@/pages/projects/overview/projectOverview.utils'
import { ticketPath } from '@/router/constants'
import type { OverviewStalledIssue } from '@/types/overview/projectOverview.types'
import { formatShortDate } from '@/utils/date.utils'

/** Les tickets en cours sans changement : le compte écrit en toutes lettres, les plus anciens et le lien vers la liste. */
export const StalledTile = ({ projectId, overview }: OverviewTileProps): ReactElement => {
  const { t } = useTranslation('projects')
  const { stalled } = overview
  const to: string = stalledTicketsPath(projectId, stalled.before)

  return (
    <Card
      title={t('overview.dashboard.stalled.title')}
      action={
        stalled.count > 0 ? (
          <Link
            className={classes['tileLink']}
            to={to}
          >
            {t('overview.dashboard.stalled.list')}
          </Link>
        ) : undefined
      }
    >
      <Box className={classes['body']}>
        {stalled.count === 0 ? (
          <p className={classes['note']}>{t('overview.dashboard.stalled.empty')}</p>
        ) : (
          <>
            <p className={classes['note']}>
              <Link
                className={classes['figureLink']}
                to={to}
              >
                {t('overview.dashboard.stalled.figure', {
                  count: stalled.count,
                  days: stalled.days,
                })}
              </Link>
            </p>
            <ul
              className={classes['list']}
              aria-label={t('overview.dashboard.stalled.oldest')}
            >
              {stalled.issues.map((issue: OverviewStalledIssue): ReactElement => (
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
                  <span className={classes['dueDate']}>
                    {t('overview.dashboard.stalled.since', {
                      date: formatShortDate(issue.updatedAt),
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Box>
    </Card>
  )
}
