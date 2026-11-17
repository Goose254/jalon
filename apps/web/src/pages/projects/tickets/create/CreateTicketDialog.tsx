// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useIssueSearch } from '@/hooks/issues/useIssueSearch'
import { TicketFormFields } from '@/pages/projects/tickets/create/TicketFormFields'
import { useCreateTicketForm } from '@/pages/projects/tickets/create/useCreateTicketForm'
import type { CreateTicketDialogProps } from '@/pages/projects/tickets/list/list.types'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'

/** Création d'un ticket : type, titre, description, priorité, responsable, epic parent, échéance, planification (points, version, sprint), étiquettes et champs du type. */
export const CreateTicketDialog = ({
  project,
  opened,
  workflow,
  fields,
  people,
  onClose,
}: CreateTicketDialogProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const state = useCreateTicketForm({ project, workflow, fields: fields ?? [], onClose })
  const searchIssues = useIssueSearch(project.id)

  const close = (): void => {
    state.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={t('create.title')}
      confirmLabel={t('create.submit')}
      loading={state.pending}
      onConfirm={state.submit}
      onCancel={close}
    >
      <TicketFormFields
        project={project}
        form={state.form}
        errors={state.errors}
        workflow={workflow}
        fields={fields ?? []}
        people={people}
        epics={state.epics}
        searchIssues={searchIssues}
        onChange={state.change}
        onSubmit={state.submit}
      />
      {state.failure !== null && <TicketError error={state.failure} />}
    </ConfirmDialog>
  )
}
