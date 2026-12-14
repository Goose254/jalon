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
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { TypeChip } from '@/pages/projects/settings/workflow/TypeChip'
import workflowClasses from '@/pages/projects/settings/workflow/Workflow.module.css'
import {
  TYPE_COLOR_KEYS,
  TYPE_ICON_KEYS,
} from '@/pages/projects/settings/workflow/workflow.constants'
import type { TypesTableProps } from '@/pages/projects/settings/workflow/workflow.types'
import type { IssueType } from '@/types/workflow/workflow.types'
import { lowerText } from '@/utils/locale.utils'

/** Types de ticket : icône et couleur (nommées en toutes lettres), drapeau epic, nombre de tickets, modification et suppression. */
export const TypesTable = ({ types, onEdit, onDelete }: TypesTableProps): ReactElement => {
  const { t } = useTranslation('projectSettings')

  // Un jeton hors des jeux proposés (créé hors de l'interface) s'affiche tel quel.
  const look = (type: IssueType): string => {
    const iconKey = TYPE_ICON_KEYS[type.icon as keyof typeof TYPE_ICON_KEYS]
    const colorKey = TYPE_COLOR_KEYS[type.color as keyof typeof TYPE_COLOR_KEYS]

    return t('workflow.types.look', {
      icon: lowerText(iconKey === undefined ? type.icon : t(iconKey)),
      color: lowerText(colorKey === undefined ? type.color : t(colorKey)),
    })
  }

  const columns: DataTableColumn<IssueType>[] = [
    {
      key: 'name',
      header: t('workflow.types.table.name'),
      render: (type: IssueType): ReactElement => (
        <Box className={workflowClasses['typeName']}>
          <TypeChip
            icon={type.icon}
            color={type.color}
          />
          <span className={classes['name']}>
            {type.name}
            {type.isEpic && <StatusBadge tone="info">{t('workflow.types.epic')}</StatusBadge>}
            {type.isSubtask && (
              <StatusBadge tone="neutral">{t('workflow.types.subtask')}</StatusBadge>
            )}
          </span>
        </Box>
      ),
    },
    {
      key: 'look',
      header: t('workflow.types.table.look'),
      muted: true,
      render: look,
    },
    {
      key: 'tickets',
      header: t('workflow.types.table.tickets'),
      muted: true,
      nowrap: true,
      render: (type: IssueType): string => t('workflow.types.tickets', { count: type.issueCount }),
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('workflow.types.table.actions')}</span>,
      align: 'right',
      render: (type: IssueType): ReactElement => (
        <Box className={classes['rowActions']}>
          <DefaultButton
            size="sm"
            aria-label={t('workflow.types.edit', { name: type.name })}
            onClick={(): void => onEdit(type)}
          >
            {t('common.edit')}
          </DefaultButton>
          <DangerButton
            size="sm"
            aria-label={t('workflow.types.delete', { name: type.name })}
            onClick={(): void => onDelete(type)}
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
      rows={types}
      getRowKey={(type: IssueType): string => type.id}
      caption={t('workflow.types.table.caption')}
    />
  )
}
