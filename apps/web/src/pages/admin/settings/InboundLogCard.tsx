// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { InboundLogEntry, InboundLogPage } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'
import { Card } from '@/components/ui/molecules/cards/Card'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { useInboundLogQuery } from '@/hooks/settings/useInboundMail'
import classes from '@/pages/admin/settings/Settings.module.css'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { formatDateTime } from '@/utils/date.utils'

const OUTCOME_TONES: Record<InboundLogEntry['outcome'], StatusTone> = {
  accepted: 'ok',
  refused: 'neutral',
  failed: 'danger',
}

/** Courriels reçus des trente derniers jours : expéditeur, projet ou ticket, issue et motif ; ni sujet ni corps. */
export const InboundLogCard = (): ReactElement => {
  const { t } = useTranslation('settings')
  const query = useInboundLogQuery()
  const entries: InboundLogEntry[] =
    query.data?.pages.flatMap((page: InboundLogPage): InboundLogEntry[] => page.entries) ?? []
  const columns: DataTableColumn<InboundLogEntry>[] = [
    {
      key: 'at',
      header: t('page.mailInLog.at'),
      nowrap: true,
      muted: true,
      render: (entry: InboundLogEntry): string => formatDateTime(entry.at),
    },
    {
      key: 'sender',
      header: t('page.mailInLog.sender'),
      grow: true,
      render: (entry: InboundLogEntry): string =>
        entry.sender ??
        (entry.senderDomain === null
          ? t('page.mailInLog.unknown')
          : t('page.mailInLog.domainOnly', { domain: entry.senderDomain })),
    },
    {
      key: 'target',
      header: t('page.mailInLog.target'),
      hideBelow: 640,
      nowrap: true,
      render: (entry: InboundLogEntry): string =>
        entry.issue !== null
          ? entry.issue.key
          : entry.project !== null
            ? entry.project.key
            : t('page.mailInLog.none'),
    },
    {
      key: 'outcome',
      header: t('page.mailInLog.outcome'),
      render: (entry: InboundLogEntry): ReactElement => (
        <Box className={classes['outcome']}>
          <StatusBadge tone={OUTCOME_TONES[entry.outcome]}>
            {t(`page.mailInLog.outcomes.${entry.outcome}`)}
          </StatusBadge>
          {entry.reason !== null && <span>{t(`page.mailInLog.reasons.${entry.reason}`)}</span>}
        </Box>
      ),
    },
  ]

  return (
    <Card
      title={t('page.mailInLog.title')}
      description={t('page.mailInLog.description')}
    >
      {query.isError && query.data === undefined && (
        <Box className={classes['form']}>
          <InlineAlert tone="danger">{t('page.loadFailed')}</InlineAlert>
        </Box>
      )}
      {query.data === undefined && !query.isError && <TableSkeleton rows={3} />}
      {query.data !== undefined && (
        <>
          <DataTable
            columns={columns}
            rows={entries}
            getRowKey={(entry: InboundLogEntry): string => entry.id}
            caption={t('page.mailInLog.title')}
            density="audit"
            embedded
            emptyState={
              <EmptyState
                title={t('page.mailInLog.empty')}
                description={t('page.mailInLog.emptyHint')}
              />
            }
          />
          {query.hasNextPage && (
            <Box className={classes['form']}>
              <SecondaryButton
                loading={query.isFetchingNextPage}
                onClick={(): void => void query.fetchNextPage()}
              >
                {t('page.mailInLog.loadMore')}
              </SecondaryButton>
            </Box>
          )}
        </>
      )}
    </Card>
  )
}
