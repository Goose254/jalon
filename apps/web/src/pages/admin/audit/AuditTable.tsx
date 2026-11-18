// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ActorName } from '@/components/ui/atoms/feedback/ActorName'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/admin/audit/Audit.module.css'
import { AuditActionCell } from '@/pages/admin/audit/AuditActionCell'
import { AuditTargetCell } from '@/pages/admin/audit/AuditTargetCell'
import type { AuditTableProps } from '@/pages/admin/audit/audit.types'
import type { AuditEvent } from '@/types/admin/audit.types'
import { formatDateTime } from '@/utils/date.utils'

/** Journal d'audit : date, acteur (« Système » sans compte), action lisible, cible, adresse. */
export const AuditTable = ({ events }: AuditTableProps): ReactElement => {
  const { t } = useTranslation('admin')

  const columns: DataTableColumn<AuditEvent>[] = [
    {
      key: 'date',
      header: t('audit.table.date'),
      nowrap: true,
      render: (event: AuditEvent): ReactElement => (
        <span className="jl-tabular">{formatDateTime(event.createdAt)}</span>
      ),
    },
    {
      key: 'actor',
      header: t('audit.table.actor'),
      render: (event: AuditEvent): ReactElement =>
        event.actor === null ? (
          <span className={classes['system']}>{t('audit.system')}</span>
        ) : (
          <ActorName
            name={event.actor.displayName}
            kind={event.actor.kind}
          />
        ),
    },
    {
      key: 'action',
      header: t('audit.table.action'),
      render: (event: AuditEvent): ReactElement => <AuditActionCell action={event.action} />,
    },
    {
      key: 'target',
      header: t('audit.table.target'),
      render: (event: AuditEvent): ReactElement => <AuditTargetCell event={event} />,
    },
    {
      key: 'ip',
      header: t('audit.table.ip'),
      nowrap: true,
      render: (event: AuditEvent): ReactElement => (
        <span className="jl-mono jl-tabular">{event.ip ?? ''}</span>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={events}
      getRowKey={(event: AuditEvent): string => event.id}
      caption={t('audit.table.caption')}
      density="audit"
      reveal
      emptyState={
        <EmptyState
          title={t('audit.emptyTitle')}
          description={t('audit.emptyText')}
        />
      }
    />
  )
}
