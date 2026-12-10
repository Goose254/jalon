// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/home/Home.module.css'
import type { FilterBlockProps } from '@/pages/home/home.types'
import { filterListPath } from '@/pages/home/layout/homeLinks.utils'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import { ticketPath } from '@/router/constants'
import type { HomeFilterIssue } from '@/types/overview/home.types'

/** Un filtre enregistré : son total, ses premiers tickets dans l'ordre de la liste, et le lien vers la liste entière. */
export const FilterBlock = ({ name, block, pending }: FilterBlockProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <Card
      title={name}
      titleBadge={
        block !== null && block.total > 0 ? (
          <StatusBadge tone="neutral">{block.total}</StatusBadge>
        ) : undefined
      }
    >
      <Box className={classes['body']}>
        {block === null ? (
          <p className={classes['note']}>
            {pending ? t('home.customise.pending') : t('home.filter.unavailable')}
          </p>
        ) : block.issues.length === 0 ? (
          <p className={classes['empty']}>{t('home.filter.empty')}</p>
        ) : (
          <ul className={classes['list']}>
            {block.issues.map((issue: HomeFilterIssue): ReactElement => (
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
                </span>
              </li>
            ))}
          </ul>
        )}
        {block !== null && (
          <p className={classes['note']}>
            <Link to={filterListPath(block)}>{t('home.filter.all', { name })}</Link>
          </p>
        )}
      </Box>
    </Card>
  )
}
