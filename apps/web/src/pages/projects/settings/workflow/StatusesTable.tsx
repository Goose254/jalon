// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { MoveButtons } from '@/pages/projects/settings/shared/MoveButtons'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { CATEGORY_TONES } from '@/pages/projects/settings/workflow/workflow.constants'
import type { StatusesTableProps } from '@/pages/projects/settings/workflow/workflow.types'
import type { IssueStatus } from '@/types/workflow/workflow.types'

/** Statuts dans l'ordre : catégorie en toutes lettres et en pastille, nombre de tickets, ordre, modification et suppression. */
export const StatusesTable = ({
  statuses,
  onMove,
  onEdit,
  onDelete,
}: StatusesTableProps): ReactElement => {
  const { t } = useTranslation('projectSettings')

  const columns: DataTableColumn<IssueStatus>[] = [
    {
      key: 'name',
      header: t('workflow.statuses.table.name'),
      render: (status: IssueStatus): ReactElement => (
        <span className={classes['name']}>{status.name}</span>
      ),
    },
    {
      key: 'category',
      header: t('workflow.statuses.table.category'),
      render: (status: IssueStatus): ReactElement => (
        <StatusBadge tone={CATEGORY_TONES[status.category]}>
          {t(`workflow.categories.${status.category}`)}
        </StatusBadge>
      ),
    },
    {
      key: 'tickets',
      header: t('workflow.statuses.table.tickets'),
      muted: true,
      nowrap: true,
      render: (status: IssueStatus): string =>
        t('workflow.statuses.tickets', { count: status.issueCount }),
    },
    {
      key: 'wip',
      header: t('workflow.statuses.table.wipLimit'),
      muted: true,
      nowrap: true,
      render: (status: IssueStatus): string =>
        status.wipLimit === null ? t('workflow.statuses.noLimit') : String(status.wipLimit),
    },
    {
      key: 'order',
      header: t('workflow.statuses.table.order'),
      render: (status: IssueStatus): ReactElement => (
        <MoveButtons
          name={status.name}
          first={statuses.indexOf(status) === 0}
          last={statuses.indexOf(status) === statuses.length - 1}
          onMove={(delta: -1 | 1): void => onMove(status, delta)}
        />
      ),
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('workflow.statuses.table.actions')}</span>,
      align: 'right',
      render: (status: IssueStatus): ReactElement => (
        <Box className={classes['rowActions']}>
          <DefaultButton
            size="sm"
            aria-label={t('workflow.statuses.edit', { name: status.name })}
            onClick={(): void => onEdit(status)}
          >
            {t('common.edit')}
          </DefaultButton>
          <DangerButton
            size="sm"
            aria-label={t('workflow.statuses.delete', { name: status.name })}
            onClick={(): void => onDelete(status)}
          >
            {t('common.delete')}
          </DangerButton>
        </Box>
      ),
    },
  ]

  return (
    <DataTable
      embedded
      columns={columns}
      rows={statuses}
      getRowKey={(status: IssueStatus): string => status.id}
      caption={t('workflow.statuses.table.caption')}
    />
  )
}
