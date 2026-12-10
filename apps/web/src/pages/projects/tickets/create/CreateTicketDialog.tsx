// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useIssueSearch } from '@/hooks/issues/useIssueSearch'
import classes from '@/pages/projects/tickets/create/Create.module.css'
import { TemplatePicker } from '@/pages/projects/tickets/create/TemplatePicker'
import { TicketFormFields } from '@/pages/projects/tickets/create/TicketFormFields'
import { useCreateTicketForm } from '@/pages/projects/tickets/create/useCreateTicketForm'
import type { CreateTicketDialogProps } from '@/pages/projects/tickets/list/list.types'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'

/**
 * Création d'un ticket : type, modèle, titre, description, priorité, responsable, epic parent, échéance, planification
 * (points, version, sprint), étiquettes et champs du type. Remplacer un titre ou une description saisis par ceux d'un
 * modèle se confirme dans une seconde boîte ; Échap ou « Garder ma saisie » les conserve.
 */
export const CreateTicketDialog = ({
  project,
  opened,
  workflow,
  fields,
  people,
  onClose,
}: CreateTicketDialogProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const state = useCreateTicketForm({ project, opened, workflow, fields: fields ?? [], onClose })
  const searchIssues = useIssueSearch(project.id)

  const close = (): void => {
    state.reset()
    onClose()
  }

  // Échap atteint aussi cette boîte quand la confirmation est ouverte : seule la confirmation y répond.
  const cancel = (): void => {
    if (!state.template.confirming) {
      close()
    }
  }

  return (
    <>
      <ConfirmDialog
        opened={opened}
        wide
        title={t('create.title')}
        confirmLabel={t('create.submit')}
        loading={state.pending}
        onConfirm={state.submit}
        onCancel={cancel}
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
          descriptionKey={state.template.descriptionKey}
          templatePicker={
            <TemplatePicker
              templates={state.template.templates}
              templateId={state.template.templateId}
              onSelect={state.template.select}
            />
          }
        />
        {state.failure !== null && <TicketError error={state.failure} />}
      </ConfirmDialog>
      <ConfirmDialog
        opened={opened && state.template.confirming}
        title={t('create.template.replaceTitle')}
        confirmLabel={t('create.template.replace')}
        cancelLabel={t('create.template.keep')}
        onConfirm={state.template.replace}
        onCancel={state.template.keep}
      >
        <p className={classes['note']}>{t('create.template.replaceText')}</p>
      </ConfirmDialog>
    </>
  )
}
