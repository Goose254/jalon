// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { MoveButtons } from '@/pages/projects/settings/shared/MoveButtons'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import templateClasses from '@/pages/projects/settings/templates/Templates.module.css'
import type { TemplatesTableProps } from '@/pages/projects/settings/templates/templates.types'
import { TypeChip } from '@/pages/projects/settings/workflow/TypeChip'
import type { IssueTemplate } from '@/types/templates/templates.types'
import type { IssueType } from '@/types/workflow/workflow.types'

/** Modèles du projet : nom et phrase, type visé, ordre, puis Modifier et le menu des autres actions. */
export const TemplatesTable = ({
  templates,
  types,
  onMove,
  onEdit,
  onDuplicate,
  onToggleDefault,
  onDelete,
}: TemplatesTableProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const typeOf = (template: IssueTemplate): IssueType | undefined =>
    types?.find((type: IssueType): boolean => type.id === template.typeId)

  const columns: DataTableColumn<IssueTemplate>[] = [
    {
      key: 'name',
      header: t('templates.table.name'),
      grow: true,
      render: (template: IssueTemplate): ReactElement => (
        <span>
          <span className={classes['name']}>
            {template.name}
            {template.isDefault && (
              <StatusBadge tone="info">{t('templates.table.default')}</StatusBadge>
            )}
          </span>
          {template.summary !== '' && (
            <span className={`${classes['sub']} ${templateClasses['summary']}`}>
              {template.summary}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'type',
      header: t('templates.table.type'),
      nowrap: true,
      render: (template: IssueTemplate): ReactElement => {
        const type: IssueType | undefined = typeOf(template)

        return (
          <span className={classes['name']}>
            {type !== undefined && (
              <TypeChip
                icon={type.icon}
                color={type.color}
              />
            )}
            <span>{type?.name ?? ''}</span>
          </span>
        )
      },
    },
    {
      key: 'order',
      header: t('templates.table.order'),
      render: (template: IssueTemplate): ReactElement => (
        <MoveButtons
          name={template.name}
          first={templates.indexOf(template) === 0}
          last={templates.indexOf(template) === templates.length - 1}
          onMove={(delta: -1 | 1): void => onMove(template, delta)}
        />
      ),
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('templates.table.actions')}</span>,
      align: 'right',
      render: (template: IssueTemplate): ReactElement => (
        <Box className={classes['rowActions']}>
          <DefaultButton
            size="sm"
            aria-label={t('templates.edit', { name: template.name })}
            onClick={(): void => onEdit(template)}
          >
            {t('common.edit')}
          </DefaultButton>
          <ActionMenu
            label={t('templates.menu', { name: template.name })}
            items={[
              {
                key: 'duplicate',
                label: t('templates.duplicate'),
                onSelect: (): void => onDuplicate(template),
              },
              {
                key: 'default',
                label: template.isDefault ? t('templates.unsetDefault') : t('templates.setDefault'),
                onSelect: (): void => onToggleDefault(template),
              },
              {
                key: 'delete',
                label: t('common.delete'),
                tone: 'danger',
                onSelect: (): void => onDelete(template),
              },
            ]}
          />
        </Box>
      ),
    },
  ]

  return (
    <DataTable
      embedded
      columns={columns}
      rows={templates}
      getRowKey={(template: IssueTemplate): string => template.id}
      caption={t('templates.table.caption')}
      emptyState={
        <EmptyState
          title={t('templates.empty.title')}
          description={t('templates.empty.text')}
        />
      }
    />
  )
}
