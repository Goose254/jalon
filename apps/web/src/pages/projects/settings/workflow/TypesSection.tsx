// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SettingsSection } from '@/pages/projects/settings/shared/SettingsSection'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import { DeleteTypeDialog } from '@/pages/projects/settings/workflow/DeleteTypeDialog'
import { TypeDialog } from '@/pages/projects/settings/workflow/TypeDialog'
import { TypesTable } from '@/pages/projects/settings/workflow/TypesTable'
import type { WorkflowSectionProps } from '@/pages/projects/settings/workflow/workflow.types'
import type { IssueType } from '@/types/workflow/workflow.types'

/** Types de ticket du projet : ajout, apparence, drapeau epic et suppression. */
export const TypesSection = ({ projectId, workflow }: WorkflowSectionProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const form = useDialogTarget<IssueType>()
  const removal = useDialogTarget<IssueType>()

  return (
    <SettingsSection
      title={t('workflow.types.title')}
      description={t('workflow.types.description')}
      addLabel={t('workflow.types.add')}
      onAdd={(): void => form.open()}
    >
      <TypesTable
        types={workflow.types}
        onEdit={(type: IssueType): void => form.open(type)}
        onDelete={(type: IssueType): void => removal.open(type)}
      />
      <TypeDialog
        key={form.item?.id ?? 'new'}
        projectId={projectId}
        type={form.item}
        opened={form.opened}
        onClose={form.close}
      />
      <DeleteTypeDialog
        projectId={projectId}
        type={removal.item}
        opened={removal.opened}
        onClose={removal.close}
      />
    </SettingsSection>
  )
}
