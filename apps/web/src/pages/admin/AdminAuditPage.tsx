// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { useAuditQuery } from '@/hooks/admin/useAuditQuery'
import classes from '@/pages/admin/audit/Audit.module.css'
import { AuditTable } from '@/pages/admin/audit/AuditTable'
import { AuditToolbar } from '@/pages/admin/audit/AuditToolbar'
import { DEFAULT_AUDIT_PERIOD } from '@/pages/admin/audit/audit.constants'
import adminClasses from '@/pages/admin/shared/Admin.module.css'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import type {
  AuditCategory,
  AuditEvent,
  AuditFilters,
  AuditPage,
  AuditPeriod,
} from '@/types/admin/audit.types'

/** Journal d'audit : lecture seule, filtré par catégorie et période, par pages à curseur. */
export const AdminAuditPage = (): ReactElement => {
  const { t } = useTranslation('admin')
  const [filters, setFilters] = useState<AuditFilters>({
    category: 'all',
    period: DEFAULT_AUDIT_PERIOD,
  })
  const query = useAuditQuery(filters)
  const events: AuditEvent[] =
    query.data?.pages.flatMap((page: AuditPage): AuditEvent[] => page.events) ?? []

  let content: ReactElement
  if (query.isError && query.data === undefined) {
    content = (
      <AdminFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton rows={6} />
  } else {
    content = (
      <Box
        className={query.isPlaceholderData ? adminClasses['busy'] : undefined}
        aria-busy={query.isPlaceholderData}
      >
        <AuditTable events={events} />
        {query.isFetchNextPageError && (
          <Box className={adminClasses['failure']}>
            <InlineAlert tone="danger">{t('audit.loadMoreFailed')}</InlineAlert>
          </Box>
        )}
        <Box className={classes['more']}>
          {events.length > 0 && (
            <p className={classes['moreNote']}>{t('audit.count', { count: events.length })}</p>
          )}
          {query.hasNextPage && (
            <SecondaryButton
              loading={query.isFetchingNextPage}
              onClick={(): void => void query.fetchNextPage()}
            >
              {t('audit.loadMore')}
            </SecondaryButton>
          )}
        </Box>
      </Box>
    )
  }

  return (
    <>
      <PageHeader
        title={t('audit.title')}
        subtitle={t('audit.subtitle')}
      />
      <AuditToolbar
        filters={filters}
        onCategoryChange={(category: AuditCategory | 'all'): void =>
          setFilters({ ...filters, category })
        }
        onPeriodChange={(period: AuditPeriod): void => setFilters({ ...filters, period })}
      />
      {content}
    </>
  )
}
