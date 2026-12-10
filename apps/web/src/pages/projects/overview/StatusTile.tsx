// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ISSUE_STATUS_CATEGORIES, type IssueStatusCategory } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { SegmentedBar } from '@/components/ui/molecules/meters/SegmentedBar'
import { roundedShares } from '@/components/ui/molecules/meters/meters.utils'
import type { MeterSegment } from '@/components/ui/molecules/types/meter.types'
import classes from '@/pages/projects/overview/Overview.module.css'
import type { StatusTileProps } from '@/pages/projects/overview/overview.types'
import { statusTicketsPath, ticketsListPath } from '@/pages/projects/overview/projectOverview.utils'
import { CATEGORY_TONE } from '@/pages/projects/tickets/shared/tickets.constants'
import { PROJECT_TABS, projectPath } from '@/router/constants'
import type { OverviewStatus } from '@/types/overview/projectOverview.types'

/** Tickets actifs par catégorie (une barre et sa légende chiffrée), puis par statut, chacun menant à sa liste. */
export const StatusTile = ({ projectId, overview, canCreate }: StatusTileProps): ReactElement => {
  const { t } = useTranslation('projects')
  const total: number = overview.statuses.reduce(
    (sum: number, status: OverviewStatus): number => sum + status.count,
    0,
  )
  const counts: number[] = ISSUE_STATUS_CATEGORIES.map(
    (category: IssueStatusCategory): number => overview.categories[category],
  )
  const percents: number[] = roundedShares(counts)
  const segments: MeterSegment[] = ISSUE_STATUS_CATEGORIES.map(
    (category: IssueStatusCategory, index: number): MeterSegment => ({
      key: category,
      label: t(`overview.dashboard.statuses.categories.${category}`),
      value: counts[index] ?? 0,
      valueText: t('overview.dashboard.statuses.share', {
        count: counts[index] ?? 0,
        percent: percents[index] ?? 0,
      }),
      tone: CATEGORY_TONE[category],
    }),
  )

  return (
    <Card
      title={t('overview.dashboard.statuses.title')}
      action={
        total > 0 ? (
          <Link
            className={classes['tileLink']}
            to={ticketsListPath(projectId)}
          >
            {t('overview.dashboard.statuses.all')}
          </Link>
        ) : undefined
      }
    >
      <Box className={classes['body']}>
        <p className={classes['headline']}>
          {t('overview.dashboard.statuses.total', { count: total })}
        </p>
        {total === 0 ? (
          <Box className={classes['meta']}>
            <p className={classes['note']}>{t('overview.dashboard.statuses.empty')}</p>
            {canCreate && (
              <Link
                className={classes['tileLink']}
                to={`${projectPath(projectId, PROJECT_TABS.tickets)}?creer=1`}
              >
                {t('overview.dashboard.statuses.create')}
              </Link>
            )}
          </Box>
        ) : (
          <>
            <SegmentedBar segments={segments} />
            <ul
              className={`${classes['list']} ${classes['statusList']}`}
              aria-label={t('overview.dashboard.statuses.list')}
            >
              {overview.statuses.map((status: OverviewStatus): ReactElement => (
                <li key={status.id}>
                  <Link
                    className={classes['statusRow']}
                    to={statusTicketsPath(projectId, status.id)}
                    aria-label={t('overview.dashboard.statuses.statusLink', {
                      name: status.name,
                      count: status.count,
                    })}
                  >
                    <span className={classes['statusName']}>{status.name}</span>
                    <span className={classes['count']}>{status.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Box>
    </Card>
  )
}
