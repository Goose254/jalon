// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { PersonCell } from '@/pages/admin/shared/PersonCell'
import { SignInMethods } from '@/pages/admin/users/SignInMethods'
import classes from '@/pages/admin/users/Users.module.css'
import { STATUS_TONE } from '@/pages/admin/users/users.constants'
import type { UsersTableProps } from '@/pages/admin/users/users.types'
import type { AdminUser } from '@/types/admin/users.types'
import { capitalizeFirst, formatRelative } from '@/utils/date.utils'

/** Tableau des comptes : une ligne par personne, cliquable pour ouvrir son détail. */
export const UsersTable = ({ users, filtered, onOpen }: UsersTableProps): ReactElement => {
  const { t } = useTranslation('admin')

  const columns: DataTableColumn<AdminUser>[] = [
    {
      key: 'user',
      header: t('users.table.user'),
      render: (user: AdminUser): ReactElement => (
        <PersonCell
          id={user.id}
          avatar={user.avatar}
          name={user.displayName}
          email={user.email}
          isAdmin={user.isInstanceAdmin}
        />
      ),
    },
    {
      key: 'method',
      header: t('users.table.method'),
      render: (user: AdminUser): ReactElement => <SignInMethods providers={user.signInProviders} />,
    },
    {
      key: 'status',
      header: t('users.table.status'),
      render: (user: AdminUser): ReactElement => (
        <StatusBadge tone={STATUS_TONE[user.status]}>
          {t(`users.status.${user.status}`)}
        </StatusBadge>
      ),
    },
    {
      key: 'lastSignIn',
      header: t('users.table.lastSignIn'),
      nowrap: true,
      muted: true,
      render: (user: AdminUser): string =>
        user.lastSignInAt === null
          ? t('users.table.neverSignedIn')
          : capitalizeFirst(formatRelative(user.lastSignInAt)),
    },
    {
      key: 'open',
      header: <span className="jl-sr-only">{t('users.table.open')}</span>,
      align: 'right',
      render: (): ReactElement => (
        <span className={classes['chevron']}>
          <Icon name="chevR" />
        </span>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={users}
      getRowKey={(user: AdminUser): string => user.id}
      caption={t('users.table.caption')}
      onRowClick={onOpen}
      isRowMuted={(user: AdminUser): boolean => user.status === 'deactivated'}
      reveal
      emptyState={
        <EmptyState
          title={t('users.empty.title')}
          description={filtered ? t('users.empty.text') : t('users.empty.none')}
        />
      }
    />
  )
}
