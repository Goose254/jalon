// -- Imports bibliothèques --
import { useState, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useTemplateMutations } from '@/hooks/templates/useTemplateMutations'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { definitionErrorKey } from '@/pages/projects/settings/shared/definitionError.utils'
import { TemplateFormFields } from '@/pages/projects/settings/templates/TemplateFormFields'
import type {
  TemplateDialogProps,
  TemplateDraft,
} from '@/pages/projects/settings/templates/templates.types'
import { changeOf, draftOf, inputOf } from '@/pages/projects/settings/templates/templates.utils'
import { templateNameSchema } from '@/schemas/templates/templates.schemas'
import type { TemplateInput } from '@/types/templates/templates.types'

/** Ajout, modification ou copie d'un modèle ; la description s'édite avec l'éditeur de la création d'un ticket. */
export const TemplateDialog = ({
  projectId,
  target,
  types,
  opened,
  onClose,
}: TemplateDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { t: tickets } = useTranslation('tickets')
  const { create, update } = useTemplateMutations(projectId)
  const copySuffix: string = t('templates.copySuffix')
  const [draft, setDraft] = useState<TemplateDraft>(draftOf(target, types, copySuffix))
  const [missing, setMissing] = useState<boolean>(false)
  const [shown, setShown] = useState<boolean>(opened)
  // Chaque ouverture repart du modèle tel que la liste le sert à ce moment.
  if (opened !== shown) {
    setShown(opened)
    if (opened) {
      setDraft(draftOf(target, types, copySuffix))
    }
  }
  const editing: boolean = target !== null && !target.duplicate
  const mutation = editing ? update : create
  const key = mutation.isError ? definitionErrorKey(mutation.error) : null
  const invalidDescription: boolean =
    draft.description.document === null && !draft.description.empty

  const close = (): void => {
    setMissing(false)
    create.reset()
    update.reset()
    onClose()
  }

  const submit = (): void => {
    const parsed = templateNameSchema.safeParse(draft.name)
    if (mutation.isPending) {
      return
    }
    setMissing(!parsed.success)
    if (!parsed.success || invalidDescription) {
      return
    }
    const input: TemplateInput = inputOf(draft, parsed.data)
    if (!editing || target === null) {
      create.mutate(input, { onSuccess: close })

      return
    }
    const change: Partial<TemplateInput> = changeOf(input, target.template)
    if (Object.keys(change).length === 0) {
      close()

      return
    }
    update.mutate({ id: target.template.id, change }, { onSuccess: close })
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={
        editing
          ? t('templates.dialog.editTitle')
          : target === null
            ? t('templates.dialog.addTitle')
            : t('templates.dialog.duplicateTitle')
      }
      confirmLabel={editing ? t('common.save') : t('common.add')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <form
        className={classes['form']}
        noValidate
        onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
          event.preventDefault()
          submit()
        }}
      >
        <TemplateFormFields
          draft={draft}
          types={types}
          nameError={
            missing
              ? t('templates.dialog.nameMissing')
              : key === 'name_taken'
                ? t('errors.name_taken')
                : undefined
          }
          descriptionError={invalidDescription ? tickets('create.errors.description') : undefined}
          onChange={(patch: Partial<TemplateDraft>): void =>
            setDraft((current: TemplateDraft): TemplateDraft => ({ ...current, ...patch }))
          }
        />
        {mutation.isError && key !== 'name_taken' && <DefinitionError error={mutation.error} />}
      </form>
    </ConfirmDialog>
  )
}
