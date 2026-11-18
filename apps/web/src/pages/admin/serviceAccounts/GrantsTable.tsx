// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { GrantsTableProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import type { ServiceAccountGrant } from '@/types/integrations/serviceAccounts.types'
import { formatShortDate } from '@/utils/date.utils'
import { roleLabel } from '@/utils/roleLabels'

/** Accords d'un compte : rôle, projet ou espace (clé et nom), date et retrait. */
export const GrantsTable = ({ grants, onRemove }: GrantsTableProps): ReactElement => {
  const { t } = useTranslation('integrations')

  const columns: DataTableColumn<ServiceAccountGrant>[] = [
    {
      key: 'role',
      header: t('grants.table.role'),
      nowrap: true,
      render: (grant: ServiceAccountGrant): string => roleLabel(grant.role),
    },
    {
      key: 'target',
      header: t('grants.table.target'),
      render: (grant: ServiceAccountGrant): ReactElement => {
        const target = grant.project ?? grant.space

        return (
          <span className={classes['who']}>
            <StatusBadge tone="outline">
              {grant.scopeType === 'project' ? t('grants.table.project') : t('grants.table.space')}
            </StatusBadge>
            <span className={classes['name']}>
              <span className={classes['nameText']}>{target?.name ?? ''}</span>
              <span className={classes['sub']}>{target?.key ?? ''}</span>
            </span>
          </span>
        )
      },
    },
    {
      key: 'date',
      header: t('grants.table.date'),
      hideBelow: 760,
      muted: true,
      nowrap: true,
      render: (grant: ServiceAccountGrant): string => formatShortDate(grant.grantedAt),
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('grants.table.actions')}</span>,
      align: 'right',
      render: (grant: ServiceAccountGrant): ReactElement => {
        const target = grant.project ?? grant.space

        return (
          <DangerButton
            size="sm"
            aria-label={t('grants.table.removeLabel', {
              role: roleLabel(grant.role),
              target: target?.name ?? '',
            })}
            onClick={(): void => onRemove(grant)}
          >
            {t('common.remove')}
          </DangerButton>
        )
      },
    },
  ]

  return (
    <DataTable
      embedded
      columns={columns}
      rows={grants}
      getRowKey={(grant: ServiceAccountGrant): string => grant.id}
      caption={t('grants.table.caption')}
      emptyState={
        <EmptyState
          title={t('grants.empty.title')}
          description={t('grants.empty.text')}
        />
      }
    />
  )
}
