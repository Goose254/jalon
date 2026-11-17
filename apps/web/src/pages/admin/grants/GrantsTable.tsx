// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { GrantPrincipalCell } from '@/pages/admin/grants/GrantPrincipalCell'
import type { GrantsTableProps } from '@/pages/admin/grants/grants.types'
import type { AccessBinding } from '@/types/admin/authz.types'
import { formatShortDate } from '@/utils/date.utils'
import { roleLabel } from '@/utils/roleLabels'

/** Accords d'instance : détenteur, rôle, date d'octroi et retrait. Les groupes montrent leur effectif. */
export const GrantsTable = ({ grants, filtered, onRemove }: GrantsTableProps): ReactElement => {
  const { t } = useTranslation('admin')

  const columns: DataTableColumn<AccessBinding>[] = [
    {
      key: 'principal',
      header: t('grants.table.principal'),
      render: (grant: AccessBinding): ReactElement => <GrantPrincipalCell grant={grant} />,
    },
    {
      key: 'role',
      header: t('grants.table.role'),
      render: (grant: AccessBinding): string => roleLabel(grant.role),
    },
    {
      key: 'since',
      header: t('grants.table.since'),
      nowrap: true,
      muted: true,
      render: (grant: AccessBinding): string => formatShortDate(grant.grantedAt),
    },
    {
      key: 'remove',
      header: <span className="jl-sr-only">{t('grants.table.remove')}</span>,
      align: 'right',
      render: (grant: AccessBinding): ReactElement => (
        <DefaultButton
          size="sm"
          aria-label={t('grants.table.removeLabel', {
            role: roleLabel(grant.role),
            name: grant.name,
          })}
          onClick={(): void => onRemove(grant)}
        >
          {t('grants.table.remove')}
        </DefaultButton>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={grants}
      getRowKey={(grant: AccessBinding): string => grant.id}
      caption={t('grants.table.caption')}
      isRowMuted={(grant: AccessBinding): boolean => !grant.active}
      reveal
      emptyState={
        <EmptyState
          title={t('grants.empty.title')}
          description={filtered ? t('grants.empty.filtered') : t('grants.empty.none')}
        />
      }
    />
  )
}
