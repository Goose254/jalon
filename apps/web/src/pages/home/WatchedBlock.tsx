// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ActorName } from '@/components/ui/atoms/feedback/ActorName'
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/home/Home.module.css'
import type { WatchedBlockProps } from '@/pages/home/home.types'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import { ticketPath } from '@/router/constants'
import type { HomeWatched } from '@/types/overview/home.types'
import { formatRelative } from '@/utils/date.utils'

/** Tickets suivis qui ont changé depuis la dernière visite, avec qui les a changés et quand. */
export const WatchedBlock = ({ total, issues, since }: WatchedBlockProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <Card
      title={t('home.watched.title')}
      description={
        since === null
          ? t('home.watched.sinceWeek')
          : t('home.watched.since', { date: formatRelative(since) })
      }
    >
      <Box className={classes['body']}>
        {issues.length === 0 ? (
          <Box className={classes['help']}>
            <p className={classes['empty']}>{t('home.watched.empty')}</p>
            <p className={classes['note']}>{t('home.watched.emptyHint')}</p>
          </Box>
        ) : (
          <ul className={classes['list']}>
            {issues.map((issue: HomeWatched): ReactElement => (
              <li
                key={issue.id}
                className={classes['item']}
              >
                <Link
                  className={classes['key']}
                  to={ticketPath(issue.projectId, issue.number)}
                >
                  {issue.key}
                </Link>
                <span className={classes['title']}>{issue.title}</span>
                <span className={classes['meta']}>
                  <StatusPill status={issue.status} />
                  {issue.changedBy !== null && (
                    <ActorName
                      id={issue.changedBy.id}
                      avatar={issue.changedBy.avatar}
                      name={issue.changedBy.displayName}
                    />
                  )}
                  <span>{formatRelative(issue.changedAt)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {total > issues.length && (
          <p className={classes['note']}>
            {t('home.watched.more', { count: total - issues.length })}
          </p>
        )}
      </Box>
    </Card>
  )
}
