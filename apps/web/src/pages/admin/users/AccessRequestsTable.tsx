// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { PersonCell } from '@/pages/admin/shared/PersonCell'
import classes from '@/pages/admin/users/Users.module.css'
import type { AccessRequestsTableProps } from '@/pages/admin/users/users.types'
import type { AccessRequest } from '@/types/admin/requests.types'
import { capitalizeFirst, formatRelative } from '@/utils/date.utils'

/** Demandes d'accès : en attente, la décision se prend en ligne ; décidées, l'issue et son auteur remplacent les boutons. */
export const AccessRequestsTable = ({
  requests,
  caption,
  decidable,
  pendingId,
  onDecide,
}: AccessRequestsTableProps): ReactElement => {
  const { t } = useTranslation('admin')

  const decision = (request: AccessRequest): ReactElement => {
    if (!decidable) {
      return (
        <Box className={classes['decision']}>
          <StatusBadge tone={request.status === 'approved' ? 'ok' : 'neutral'}>
            {request.status === 'approved' ? t('requests.approved') : t('requests.refused')}
          </StatusBadge>
        </Box>
      )
    }

    return (
      <Box className={classes['decision']}>
        <PrimaryButton
          size="sm"
          aria-label={t('requests.approveLabel', { name: request.name })}
          loading={pendingId === request.id}
          disabled={pendingId !== null || request.existingAccount?.linkable === false}
          onClick={(): void => onDecide(request, 'approve')}
        >
          {t('requests.approve')}
        </PrimaryButton>
        <DefaultButton
          size="sm"
          aria-label={t('requests.refuseLabel', { name: request.name })}
          disabled={pendingId !== null}
          onClick={(): void => onDecide(request, 'refuse')}
        >
          {t('requests.refuse')}
        </DefaultButton>
      </Box>
    )
  }

  const columns: DataTableColumn<AccessRequest>[] = [
    {
      key: 'requester',
      header: t('requests.requester'),
      render: (request: AccessRequest): ReactElement => (
        <>
          <PersonCell
            name={request.name}
            email={request.email}
          />
          {request.existingAccount !== null && (
            <p className={classes['existing']}>
              {t('requests.existing', { name: request.existingAccount.displayName })}
              {!request.existingAccount.linkable && ` ${t('requests.existingBlocked')}`}
            </p>
          )}
        </>
      ),
    },
    {
      key: 'account',
      header: t('requests.account'),
      muted: true,
      render: (request: AccessRequest): ReactElement => (
        <span className={classes['method']}>
          <Icon name="gitlab" />
          {request.username === null ? t('common.unknown') : `@${request.username}`}
        </span>
      ),
    },
    {
      key: 'requested',
      header: decidable ? t('requests.requested') : t('requests.decided'),
      nowrap: true,
      muted: true,
      render: (request: AccessRequest): string =>
        capitalizeFirst(
          formatRelative(decidable ? request.createdAt : (request.decidedAt ?? request.createdAt)),
        ),
    },
    {
      key: 'decision',
      header: t('requests.decision'),
      align: 'right',
      render: decision,
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={requests}
      getRowKey={(request: AccessRequest): string => request.id}
      caption={caption}
      isRowMuted={(): boolean => !decidable}
    />
  )
}
