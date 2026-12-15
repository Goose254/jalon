// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { GuestScopeGuestView, GuestScopeShareView } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { useGuestScopeMutations } from '@/hooks/guests/useGuestScope'
import { GuestScopeShares } from '@/pages/guests/GuestScopeShares'
import classes from '@/pages/guests/GuestShares.module.css'
import { scopeErrorKey } from '@/pages/guests/guestErrors.utils'
import type { GuestScopeTableProps } from '@/pages/guests/types'

/**
 * Les invités rattachés au projet ou à l'espace : nom, adresse, état et partages d'ici seulement ; retirer un partage.
 */
export const GuestScopeTable = ({ scope, guests }: GuestScopeTableProps): ReactElement => {
  const { t } = useTranslation('guests')
  const { revokeShare } = useGuestScopeMutations(scope)
  const failure: Error | null = revokeShare.error

  const columns: DataTableColumn<GuestScopeGuestView>[] = [
    {
      key: 'guest',
      header: t('scope.guest'),
      render: (guest: GuestScopeGuestView): ReactElement => (
        <Box>
          <Box>{guest.displayName}</Box>
          <Box className={classes['muted']}>{guest.email}</Box>
        </Box>
      ),
    },
    {
      key: 'status',
      header: t('scope.status'),
      muted: true,
      hideBelow: 640,
      render: (guest: GuestScopeGuestView): string => t(`scope.statuses.${guest.status}`),
    },
    {
      key: 'shares',
      header: t('scope.shares'),
      grow: true,
      render: (guest: GuestScopeGuestView): ReactElement => (
        <GuestScopeShares
          shares={guest.shares}
          busy={revokeShare.isPending}
          onRevoke={(share: GuestScopeShareView): void => revokeShare.mutate(share)}
        />
      ),
    },
  ]

  return (
    <Box className={classes['stack']}>
      {failure !== null && (
        <InlineAlert tone="danger">{t(`scope.errors.${scopeErrorKey(failure)}`)}</InlineAlert>
      )}
      <DataTable
        columns={columns}
        rows={guests}
        getRowKey={(guest: GuestScopeGuestView): string => guest.id}
        caption={t('scope.caption')}
        isRowMuted={(guest: GuestScopeGuestView): boolean => guest.status === 'deactivated'}
        embedded
        emptyState={<p className={classes['muted']}>{t('scope.empty')}</p>}
      />
    </Box>
  )
}
