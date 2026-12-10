// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/home/Home.module.css'
import type { DueBlockProps } from '@/pages/home/home.types'
import { dueListPath } from '@/pages/home/layout/homeLinks.utils'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import { ticketPath } from '@/router/constants'
import type { HomeIssue } from '@/types/overview/home.types'
import { formatLongDate } from '@/utils/date.utils'

/**
 * Échéances : les tickets assignés à la personne, non terminés, en retard ou dus dans les sept jours, les retards
 * d'abord. Le retard se lit dans le texte de sa pastille, pas seulement dans sa couleur.
 */
export const DueBlock = ({ due }: DueBlockProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <Card
      title={t('home.due.title')}
      titleBadge={
        due !== null && due.total > 0 ? (
          <StatusBadge tone="neutral">{due.total}</StatusBadge>
        ) : undefined
      }
    >
      <Box className={classes['body']}>
        {due === null ? (
          <p className={classes['note']}>{t('home.customise.pending')}</p>
        ) : due.issues.length === 0 ? (
          <Box className={classes['help']}>
            <p className={classes['empty']}>{t('home.due.empty')}</p>
            <p className={classes['note']}>{t('home.due.emptyHint')}</p>
          </Box>
        ) : (
          <ul className={classes['list']}>
            {due.issues.map((issue: HomeIssue): ReactElement => (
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
                        {t('home.due.overdue', { date: formatLongDate(issue.dueDate) })}
                      </StatusBadge>
                    ) : (
                      <span>{t('home.due.on', { date: formatLongDate(issue.dueDate) })}</span>
                    ))}
                </span>
              </li>
            ))}
          </ul>
        )}
        {due !== null && due.total > 0 && (
          <p className={classes['note']}>
            {due.total > due.issues.length &&
              `${t('home.due.more', { count: due.total - due.issues.length })} `}
            <Link to={dueListPath(due.until)}>{t('home.due.all')}</Link>
          </p>
        )}
      </Box>
    </Card>
  )
}
