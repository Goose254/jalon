// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { FIELD_KIND_KEYS } from '@/pages/projects/settings/fields/fields.constants'
import type { FieldsTableProps } from '@/pages/projects/settings/fields/fields.types'
import { hasOptions } from '@/pages/projects/settings/fields/fields.utils'
import { MoveButtons } from '@/pages/projects/settings/shared/MoveButtons'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import type { CustomField } from '@/types/fields/fields.types'
import type { IssueType } from '@/types/workflow/workflow.types'

/** Champs du projet : genre en toutes lettres, obligatoire ou non, types visés, puis les actions de la ligne. */
export const FieldsTable = ({
  fields,
  types,
  archived,
  onMove,
  onEdit,
  onOptions,
  onArchive,
  onRestore,
  onDelete,
}: FieldsTableProps): ReactElement => {
  const { t } = useTranslation('projectSettings')

  const typesOf = (field: CustomField): string => {
    if (field.typeIds.length === 0) {
      return t('fields.table.allTypes')
    }
    const names: string[] = field.typeIds.map(
      (id: string): string => types?.find((type: IssueType): boolean => type.id === id)?.name ?? '',
    )

    return names.filter((name: string): boolean => name !== '').join(', ')
  }

  const columns: DataTableColumn<CustomField>[] = [
    {
      key: 'name',
      header: t('fields.table.name'),
      render: (field: CustomField): ReactElement => (
        <span>
          <span className={classes['name']}>{field.name}</span>
          <span className={classes['sub']}>{typesOf(field)}</span>
        </span>
      ),
    },
    {
      key: 'kind',
      header: t('fields.table.kind'),
      nowrap: true,
      render: (field: CustomField): ReactElement => (
        <span>
          {t(FIELD_KIND_KEYS[field.kind])}
          <span className={classes['sub']}>
            {field.required ? t('fields.table.required') : t('fields.table.optional')}
          </span>
        </span>
      ),
    },
    ...(archived
      ? []
      : [
          {
            key: 'order',
            header: t('fields.table.order'),
            render: (field: CustomField): ReactElement => (
              <MoveButtons
                name={field.name}
                first={fields.indexOf(field) === 0}
                last={fields.indexOf(field) === fields.length - 1}
                onMove={(delta: -1 | 1): void => onMove(field, delta)}
              />
            ),
          },
        ]),
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('fields.table.actions')}</span>,
      align: 'right',
      render: (field: CustomField): ReactElement => (
        <Box className={classes['rowActions']}>
          {!archived && hasOptions(field.kind) && (
            <DefaultButton
              size="sm"
              aria-label={t('fields.options.open', { name: field.name })}
              onClick={(): void => onOptions(field)}
            >
              {t('fields.options.label')}
            </DefaultButton>
          )}
          {!archived && (
            <DefaultButton
              size="sm"
              aria-label={t('fields.edit', { name: field.name })}
              onClick={(): void => onEdit(field)}
            >
              {t('common.edit')}
            </DefaultButton>
          )}
          <DefaultButton
            size="sm"
            aria-label={
              archived
                ? t('fields.restore', { name: field.name })
                : t('fields.archive', { name: field.name })
            }
            onClick={(): void => (archived ? onRestore(field) : onArchive(field))}
          >
            {archived ? t('fields.restoreLabel') : t('fields.archiveLabel')}
          </DefaultButton>
          <DangerButton
            size="sm"
            aria-label={t('fields.delete', { name: field.name })}
            onClick={(): void => onDelete(field)}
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
      rows={fields}
      getRowKey={(field: CustomField): string => field.id}
      isRowMuted={(): boolean => archived}
      caption={archived ? t('fields.table.archivedCaption') : t('fields.table.caption')}
      emptyState={
        <EmptyState
          title={archived ? t('fields.empty.archivedTitle') : t('fields.empty.title')}
          description={archived ? t('fields.empty.archivedText') : t('fields.empty.text')}
        />
      }
    />
  )
}
