// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useAccessRequestsQuery, useDecideAccessRequest } from '@/hooks/admin/useAccessRequests'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { isConflict, isForbidden } from '@/pages/admin/shared/adminError.utils'
import { AccessRequestLinkDialog } from '@/pages/admin/users/AccessRequestLinkDialog'
import { AccessRequestsTable } from '@/pages/admin/users/AccessRequestsTable'
import classes from '@/pages/admin/users/Users.module.css'
import type { AccessDecision, AccessRequest } from '@/types/admin/requests.types'

/** Demandes d'accès : les demandes en attente avec approuver et refuser, puis les décidées, estompées. */
export const AccessRequestsTab = (): ReactElement => {
  const { t } = useTranslation('admin')
  const query = useAccessRequestsQuery()
  const decide = useDecideAccessRequest()
  const [linking, setLinking] = useState<AccessRequest | null>(null)

  if (query.isError) {
    return (
      <AdminFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }
  if (query.data === undefined) {
    return <TableSkeleton rows={3} />
  }

  const pending: AccessRequest[] = query.data.filter(
    (request: AccessRequest): boolean => request.status === 'pending',
  )
  const decided: AccessRequest[] = query.data.filter(
    (request: AccessRequest): boolean => request.status !== 'pending',
  )
  const pendingId: string | null = decide.isPending ? (decide.variables?.id ?? null) : null
  const onDecide = (request: AccessRequest, decision: AccessDecision): void => {
    if (decision === 'approve' && request.existingAccount !== null) {
      setLinking(request)

      return
    }
    decide.mutate({ id: request.id, decision })
  }

  return (
    <>
      <p className={classes['intro']}>{t('requests.intro')}</p>
      {decide.isError && (
        <Box className={classes['decideAlert']}>
          <InlineAlert tone="danger">
            {isConflict(decide.error)
              ? t('requests.conflict')
              : isForbidden(decide.error)
                ? t('requests.forbidden')
                : t('requests.decideFailed')}
          </InlineAlert>
        </Box>
      )}
      <Box>
        {pending.length === 0 ? (
          <EmptyState
            title={t('requests.emptyTitle')}
            description={t('requests.emptyText')}
          />
        ) : (
          <AccessRequestsTable
            requests={pending}
            caption={t('requests.caption')}
            decidable
            pendingId={pendingId}
            onDecide={onDecide}
          />
        )}
      </Box>
      {decided.length > 0 && (
        <Box className={classes['sectionGap']}>
          <SectionTitle level={2}>{t('requests.decidedTitle')}</SectionTitle>
          <AccessRequestsTable
            requests={decided}
            caption={t('requests.decidedCaption')}
            decidable={false}
            pendingId={null}
            onDecide={onDecide}
          />
        </Box>
      )}
      {linking !== null && (
        <AccessRequestLinkDialog
          request={linking}
          loading={decide.isPending}
          onCancel={(): void => setLinking(null)}
          onConfirm={(): void => {
            decide.mutate({ id: linking.id, decision: 'approve' })
            setLinking(null)
          }}
        />
      )}
    </>
  )
}
