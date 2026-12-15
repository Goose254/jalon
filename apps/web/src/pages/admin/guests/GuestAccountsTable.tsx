// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { GuestAccountView } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import type { GuestAccountsTableProps } from '@/pages/admin/guests/guests.types'
import classes from '@/pages/guests/GuestShares.module.css'
import { formatRelative, formatShortDate } from '@/utils/date.utils'

/** Comptes invités de l'instance : identité, état, partages par projet ou espace, et les gestes de l'administrateur. */
export const GuestAccountsTable = ({
  guests,
  busy,
  onDeactivate,
  onActivate,
  onDelete,
  onScopes,
}: GuestAccountsTableProps): ReactElement => {
  const { t } = useTranslation('guests')

  const columns: DataTableColumn<GuestAccountView>[] = [
    {
      key: 'guest',
      header: t('admin.guest'),
      render: (guest: GuestAccountView): ReactElement => (
        <Box>
          <Box>{guest.displayName}</Box>
          <Box className={classes['muted']}>{guest.email}</Box>
        </Box>
      ),
    },
    {
      key: 'status',
      header: t('admin.status'),
      muted: true,
      hideBelow: 640,
      render: (guest: GuestAccountView): string => t(`scope.statuses.${guest.status}`),
    },
    {
      key: 'scopes',
      header: t('admin.scopes'),
      muted: true,
      hideBelow: 720,
      render: (guest: GuestAccountView): string =>
        guest.scopes.length === 0
          ? t('admin.noScopes')
          : guest.scopes
              .map((scope: GuestAccountView['scopes'][number]): string => scope.name)
              .join(', '),
    },
    {
      key: 'shares',
      header: t('admin.shares'),
      grow: true,
      hideBelow: 520,
      render: (guest: GuestAccountView): ReactElement => (
        <ul className={classes['shares']}>
          {guest.shares.map((share: GuestAccountView['shares'][number]): ReactElement => (
            <li
              key={share.id}
              className={classes['share']}
            >
              <span className={classes['muted']}>{share.scopeName}</span>
              <span>
                {share.target.key !== null && `${share.target.key} `}
                {share.title}
              </span>
              {share.expiresAt !== null && (
                <span className={classes['muted']}>
                  {t('share.expires', { date: formatShortDate(share.expiresAt) })}
                </span>
              )}
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: 'lastSignIn',
      header: t('admin.lastSignIn'),
      muted: true,
      nowrap: true,
      hideBelow: 1360,
      render: (guest: GuestAccountView): string =>
        guest.lastSignInAt === null ? t('admin.never') : formatRelative(guest.lastSignInAt),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (guest: GuestAccountView): ReactElement => (
        <Box className={classes['share']}>
          <DefaultButton
            size="sm"
            disabled={busy}
            onClick={(): void => onScopes(guest)}
          >
            {t('admin.scopesAction')}
          </DefaultButton>
          {guest.status === 'deactivated' && (
            <DefaultButton
              size="sm"
              disabled={busy}
              onClick={(): void => onActivate(guest)}
            >
              {t('admin.activate')}
            </DefaultButton>
          )}
          {guest.status === 'active' && (
            <DefaultButton
              size="sm"
              disabled={busy}
              onClick={(): void => onDeactivate(guest)}
            >
              {t('admin.deactivate')}
            </DefaultButton>
          )}
          <DangerButton
            size="sm"
            disabled={busy}
            onClick={(): void => onDelete(guest)}
          >
            {t('admin.delete')}
          </DangerButton>
        </Box>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={guests}
      getRowKey={(guest: GuestAccountView): string => guest.id}
      caption={t('admin.caption')}
      isRowMuted={(guest: GuestAccountView): boolean => guest.status === 'deactivated'}
      reveal
      emptyState={<EmptyState title={t('admin.empty')} />}
    />
  )
}
