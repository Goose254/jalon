// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import { Card } from '@/components/ui/molecules/cards/Card'
import { RankedBars } from '@/components/ui/molecules/meters/RankedBars'
import type { RankedBarItem } from '@/components/ui/molecules/types/meter.types'
import classes from '@/pages/projects/overview/Overview.module.css'
import type { OverviewTileProps } from '@/pages/projects/overview/overview.types'
import { assigneeTicketsPath } from '@/pages/projects/overview/projectOverview.utils'
import type { OverviewWorkload } from '@/types/overview/projectOverview.types'

/** Tickets non terminés par responsable : les plus chargés, les non assignés, puis le reste additionné. */
export const WorkloadTile = ({ projectId, overview }: OverviewTileProps): ReactElement => {
  const { t } = useTranslation('projects')
  const { assignees, unassigned, others }: OverviewWorkload = overview.workload
  const count = (value: number): string => t('overview.dashboard.workload.count', { count: value })
  const items: RankedBarItem[] = assignees.map(
    ({ assignee, count: value }: OverviewWorkload['assignees'][number]): RankedBarItem => ({
      key: assignee.id,
      value,
      valueText: count(value),
      label: (
        <>
          <UserAvatar
            person={assignee}
            size="sm"
          />
          <Link
            className={classes['person']}
            to={assigneeTicketsPath(projectId, assignee.id)}
            aria-label={t('overview.dashboard.workload.link', {
              name: assignee.displayName,
              count: value,
            })}
          >
            {assignee.displayName}
          </Link>
        </>
      ),
    }),
  )
  if (unassigned > 0) {
    items.push({
      key: 'none',
      value: unassigned,
      valueText: count(unassigned),
      label: (
        <Link
          className={classes['person']}
          to={assigneeTicketsPath(projectId, 'none')}
          aria-label={t('overview.dashboard.workload.link', {
            name: t('overview.dashboard.workload.unassigned'),
            count: unassigned,
          })}
        >
          {t('overview.dashboard.workload.unassigned')}
        </Link>
      ),
    })
  }
  if (others > 0) {
    items.push({
      key: 'others',
      value: others,
      valueText: count(others),
      label: <span className={classes['person']}>{t('overview.dashboard.workload.others')}</span>,
    })
  }

  return (
    <Card title={t('overview.dashboard.workload.title')}>
      <Box className={classes['body']}>
        {items.length === 0 ? (
          <p className={classes['note']}>{t('overview.dashboard.workload.empty')}</p>
        ) : (
          <RankedBars
            label={t('overview.dashboard.workload.list')}
            items={items}
          />
        )}
      </Box>
    </Card>
  )
}
