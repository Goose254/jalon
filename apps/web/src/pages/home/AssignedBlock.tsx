// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/home/Home.module.css'
import type { AssignedBlockProps } from '@/pages/home/home.types'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import { projectHomePath, ROUTES, ticketPath } from '@/router/constants'
import type { HomeIssue } from '@/types/overview/home.types'
import { formatShortDate } from '@/utils/date.utils'

/** Regroupe les tickets par projet en gardant l'ordre où ils arrivent (en retard d'abord, puis par échéance). */
const groupByProject = (issues: readonly HomeIssue[]): [string, HomeIssue[]][] => {
  const groups: Map<string, HomeIssue[]> = new Map()
  for (const issue of issues) {
    groups.set(issue.projectId, [...(groups.get(issue.projectId) ?? []), issue])
  }

  return [...groups]
}

/** Tickets assignés à la personne et non terminés, par projet : statut, échéance et retard. */
export const AssignedBlock = ({ total, issues }: AssignedBlockProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <Card
      title={t('home.assigned.title')}
      titleBadge={total > 0 ? <StatusBadge tone="neutral">{total}</StatusBadge> : undefined}
    >
      <Box className={classes['body']}>
        {issues.length === 0 ? (
          <Box className={classes['help']}>
            <p className={classes['empty']}>{t('home.assigned.empty')}</p>
            <p className={classes['note']}>{t('home.assigned.emptyHint')}</p>
            <Link to={ROUTES.projects}>{t('home.assigned.browse')}</Link>
          </Box>
        ) : (
          groupByProject(issues).map(([projectId, group]: [string, HomeIssue[]]): ReactElement => (
            <Box
              key={projectId}
              className={classes['group']}
            >
              <h3 className={classes['groupHead']}>
                <Link to={projectHomePath(projectId)}>{group[0]?.projectKey}</Link>
                <span>{group[0]?.projectName}</span>
              </h3>
              <ul className={classes['list']}>
                {group.map((issue: HomeIssue): ReactElement => (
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
                      {issue.dueDate !== null &&
                        (issue.overdue ? (
                          <StatusBadge tone="danger">
                            {t('home.assigned.overdue', { date: formatShortDate(issue.dueDate) })}
                          </StatusBadge>
                        ) : (
                          <span>
                            {t('home.assigned.due', { date: formatShortDate(issue.dueDate) })}
                          </span>
                        ))}
                    </span>
                  </li>
                ))}
              </ul>
            </Box>
          ))
        )}
        {total > issues.length && (
          <p className={classes['note']}>
            {t('home.assigned.more', { count: total - issues.length })}{' '}
            <Link to={ROUTES.myTickets}>{t('home.assigned.all')}</Link>
          </p>
        )}
      </Box>
    </Card>
  )
}
