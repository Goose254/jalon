// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { useTemplateMutations } from '@/hooks/templates/useTemplateMutations'
import { useTemplatesQuery } from '@/hooks/templates/useTemplatesQuery'
import { useWorkflowQuery } from '@/hooks/workflow/useWorkflowQuery'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { SettingsSection } from '@/pages/projects/settings/shared/SettingsSection'
import { neighbourOf, swapIds } from '@/pages/projects/settings/shared/order.utils'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import { DeleteTemplateDialog } from '@/pages/projects/settings/templates/DeleteTemplateDialog'
import { TemplateDialog } from '@/pages/projects/settings/templates/TemplateDialog'
import { TemplatesTable } from '@/pages/projects/settings/templates/TemplatesTable'
import type { TemplateTarget } from '@/pages/projects/settings/templates/templates.types'
import { sortedTemplates } from '@/pages/projects/settings/templates/templates.utils'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { projectHomePath } from '@/router/constants'
import { TEMPLATES_MAX } from '@/schemas/templates/templates.schemas'
import type { IssueTemplate } from '@/types/templates/templates.types'

/** Modèles de ticket : liste ordonnée, défaut par type, édition et copie. Sans le droit de les gérer, retour à l'aperçu. */
export const ProjectTemplatesTab = (): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { project } = useProjectContext()
  const canManage: boolean = project.permissions.includes('project.templates.manage')
  const templates = useTemplatesQuery(project.id, canManage)
  const workflow = useWorkflowQuery(project.id)
  const { order, setDefault } = useTemplateMutations(project.id)
  const form = useDialogTarget<TemplateTarget>()
  const removal = useDialogTarget<IssueTemplate>()

  if (!canManage) {
    return (
      <Navigate
        to={projectHomePath(project.id)}
        replace
      />
    )
  }
  const loadError: Error | null = templates.error ?? workflow.error
  if (loadError !== null) {
    return (
      <ProjectFailure
        error={loadError}
        onRetry={(): void => {
          void templates.refetch()
          void workflow.refetch()
        }}
      />
    )
  }
  if (templates.data === undefined || workflow.data === undefined) {
    return <TableSkeleton />
  }

  const all: IssueTemplate[] = sortedTemplates(templates.data)
  const full: boolean = all.length >= TEMPLATES_MAX
  const failure: Error | null = order.error ?? setDefault.error

  const move = (template: IssueTemplate, delta: -1 | 1): void => {
    const neighbour: IssueTemplate | undefined = neighbourOf(all, template.id, delta)
    if (neighbour !== undefined && !order.isPending) {
      order.mutate(
        swapIds(
          all.map((candidate: IssueTemplate): string => candidate.id),
          template.id,
          neighbour.id,
        ),
      )
    }
  }

  return (
    <Box className={classes['stack']}>
      {failure !== null && <DefinitionError error={failure} />}
      <SettingsSection
        title={t('templates.title')}
        description={t('templates.description')}
        addLabel={full ? undefined : t('templates.add')}
        onAdd={(): void => form.open()}
      >
        {full && (
          <Box className={classes['padded']}>
            <InlineAlert tone="info">{t('templates.full', { count: TEMPLATES_MAX })}</InlineAlert>
          </Box>
        )}
        <TemplatesTable
          templates={all}
          types={workflow.data.types}
          onMove={move}
          onEdit={(template: IssueTemplate): void => form.open({ template, duplicate: false })}
          onDuplicate={(template: IssueTemplate): void => form.open({ template, duplicate: true })}
          onToggleDefault={(template: IssueTemplate): void =>
            setDefault.mutate({ id: template.id, isDefault: !template.isDefault })
          }
          onDelete={(template: IssueTemplate): void => removal.open(template)}
        />
      </SettingsSection>
      <TemplateDialog
        key={`${form.item?.template.id ?? 'new'}-${String(form.item?.duplicate ?? false)}`}
        projectId={project.id}
        target={form.item}
        types={workflow.data.types}
        opened={form.opened}
        onClose={form.close}
      />
      <DeleteTemplateDialog
        projectId={project.id}
        template={removal.item}
        opened={removal.opened}
        onClose={removal.close}
      />
    </Box>
  )
}
