// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import { TokenExpiryCell } from '@/pages/admin/serviceAccounts/TokenExpiryCell'
import type { AccountsTableProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { serviceAccountPath } from '@/router/constants'
import type { ServiceAccount } from '@/types/integrations/serviceAccounts.types'
import { formatRelative } from '@/utils/date.utils'

/** Comptes de service : nom, état, accords, jetons actifs, échéance la plus proche et dernière utilisation. */
export const AccountsTable = ({ accounts }: AccountsTableProps): ReactElement => {
  const { t } = useTranslation('integrations')

  const columns: DataTableColumn<ServiceAccount>[] = [
    {
      key: 'name',
      header: t('accounts.table.name'),
      render: (account: ServiceAccount): ReactElement => (
        <span className={classes['name']}>
          <Link
            className={classes['nameText']}
            to={serviceAccountPath(account.id)}
          >
            {account.name}
          </Link>
          {account.description !== '' && (
            <span className={classes['sub']}>{account.description}</span>
          )}
        </span>
      ),
    },
    {
      key: 'state',
      header: t('accounts.table.state'),
      nowrap: true,
      render: (account: ServiceAccount): ReactElement => (
        <StatusBadge tone={account.active ? 'ok' : 'neutral'}>
          {account.active ? t('accounts.state.active') : t('accounts.state.deactivated')}
        </StatusBadge>
      ),
    },
    {
      key: 'grants',
      header: t('accounts.table.grants'),
      nowrap: true,
      hideBelow: 700,
      render: (account: ServiceAccount): string =>
        t('accounts.table.grantCount', { count: account.grantCount }),
    },
    {
      key: 'tokens',
      header: t('accounts.table.tokens'),
      nowrap: true,
      render: (account: ServiceAccount): string =>
        t('accounts.table.tokenCount', { count: account.activeTokenCount }),
    },
    {
      key: 'expiry',
      header: t('accounts.table.expiry'),
      nowrap: true,
      render: (account: ServiceAccount): ReactElement => (
        <TokenExpiryCell iso={account.nextTokenExpiry} />
      ),
    },
    {
      key: 'lastUsed',
      header: t('accounts.table.lastUsed'),
      nowrap: true,
      hideBelow: 880,
      render: (account: ServiceAccount): ReactElement => (
        <span className={classes['muted']}>
          {account.lastUsedAt === null
            ? t('accounts.table.neverUsed')
            : formatRelative(account.lastUsedAt)}
        </span>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={accounts}
      getRowKey={(account: ServiceAccount): string => account.id}
      caption={t('accounts.table.caption')}
      isRowMuted={(account: ServiceAccount): boolean => !account.active}
      reveal
      emptyState={
        <EmptyState
          title={t('accounts.empty.title')}
          description={t('accounts.empty.text')}
        />
      }
    />
  )
}
