// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { useFieldMutations } from '@/hooks/fields/useFieldMutations'
import { useFieldsQuery } from '@/hooks/fields/useFieldsQuery'
import { useWorkflowQuery } from '@/hooks/workflow/useWorkflowQuery'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { DeleteFieldDialog } from '@/pages/projects/settings/fields/DeleteFieldDialog'
import { FieldDialog } from '@/pages/projects/settings/fields/FieldDialog'
import { FieldsTable } from '@/pages/projects/settings/fields/FieldsTable'
import { OptionsPanel } from '@/pages/projects/settings/fields/OptionsPanel'
import { sortedFields } from '@/pages/projects/settings/fields/fields.utils'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { SettingsSection } from '@/pages/projects/settings/shared/SettingsSection'
import { neighbourOf, swapIds } from '@/pages/projects/settings/shared/order.utils'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { projectHomePath } from '@/router/constants'
import type { CustomField } from '@/types/fields/fields.types'

/** Champs personnalisés : définitions dans l'ordre, archivés à part, options des champs à choix. Sans le droit de les gérer, retour à l'aperçu. */
export const ProjectFieldsTab = (): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { project } = useProjectContext()
  const canManage: boolean = project.permissions.includes('project.fields.manage')
  const fields = useFieldsQuery(project.id)
  const workflow = useWorkflowQuery(project.id)
  const { order, archive, restore } = useFieldMutations(project.id)
  const form = useDialogTarget<CustomField>()
  const removal = useDialogTarget<CustomField>()
  const panel = useDialogTarget<CustomField>()

  if (!canManage) {
    return (
      <Navigate
        to={projectHomePath(project.id)}
        replace
      />
    )
  }
  if (fields.isError) {
    return (
      <ProjectFailure
        error={fields.error}
        onRetry={(): void => void fields.refetch()}
      />
    )
  }
  if (fields.data === undefined) {
    return <TableSkeleton />
  }

  const all: CustomField[] = sortedFields(fields.data)
  const active: CustomField[] = all.filter((field: CustomField): boolean => !field.archived)
  const archived: CustomField[] = all.filter((field: CustomField): boolean => field.archived)
  const types = workflow.data?.types ?? null
  const failure: Error | null = order.error ?? archive.error ?? restore.error
  // Le champ du panneau est relu dans la liste à jour : ses options changent à chaque action.
  const paneled: CustomField | null =
    all.find((field: CustomField): boolean => field.id === panel.item?.id) ?? panel.item

  const move = (field: CustomField, delta: -1 | 1): void => {
    const neighbour: CustomField | undefined = neighbourOf(active, field.id, delta)
    if (neighbour !== undefined && !order.isPending) {
      order.mutate(
        swapIds(
          all.map((candidate: CustomField): string => candidate.id),
          field.id,
          neighbour.id,
        ),
      )
    }
  }

  const table = (rows: CustomField[], isArchived: boolean): ReactElement => (
    <FieldsTable
      fields={rows}
      types={types}
      archived={isArchived}
      onMove={move}
      onEdit={(field: CustomField): void => form.open(field)}
      onOptions={(field: CustomField): void => panel.open(field)}
      onArchive={(field: CustomField): void => archive.mutate(field.id)}
      onRestore={(field: CustomField): void => restore.mutate(field.id)}
      onDelete={(field: CustomField): void => removal.open(field)}
    />
  )

  return (
    <Box className={classes['stack']}>
      <InlineAlert tone="info">{t('fields.live')}</InlineAlert>
      {failure !== null && <DefinitionError error={failure} />}
      <SettingsSection
        title={t('fields.title')}
        description={t('fields.description')}
        addLabel={t('fields.add')}
        onAdd={(): void => form.open()}
      >
        {table(active, false)}
      </SettingsSection>
      {archived.length > 0 && (
        <SettingsSection
          title={t('fields.archivedTitle')}
          description={t('fields.archivedDescription')}
        >
          {table(archived, true)}
        </SettingsSection>
      )}
      <FieldDialog
        key={form.item?.id ?? 'new'}
        projectId={project.id}
        field={form.item}
        types={types}
        opened={form.opened}
        onClose={form.close}
      />
      <DeleteFieldDialog
        projectId={project.id}
        field={removal.item}
        opened={removal.opened}
        onClose={removal.close}
      />
      <OptionsPanel
        projectId={project.id}
        field={paneled}
        opened={panel.opened}
        onClose={panel.close}
      />
    </Box>
  )
}
