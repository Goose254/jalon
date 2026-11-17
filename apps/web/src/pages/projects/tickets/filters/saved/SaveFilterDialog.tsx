// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useSavedFilterMutations } from '@/hooks/filters/useSavedFilters'
import classes from '@/pages/projects/tickets/filters/Filters.module.css'
import type { SaveFilterDialogProps } from '@/pages/projects/tickets/filters/filters.types'
import { SavedFilterError } from '@/pages/projects/tickets/filters/saved/SavedFilterError'
import { queryToSave } from '@/pages/projects/tickets/filters/saved/savedFilters.utils'
import { FILTER_NAME_MAX, filterNameSchema } from '@/schemas/filters/filters.schemas'

/**
 * Enregistre les filtres affichés sous un nom. Le partage avec le projet n'est proposé qu'à qui gère les
 * réglages du projet ; un filtre sur tous les projets ne se partage pas.
 */
export const SaveFilterDialog = ({
  opened,
  onClose,
  scope,
}: SaveFilterDialogProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { create } = useSavedFilterMutations()
  const [name, setName] = useState<string>('')
  const [shared, setShared] = useState<boolean>(false)
  const [missing, setMissing] = useState<boolean>(false)
  const canShare: boolean = scope.canShare && scope.projectId !== null

  const close = (): void => {
    setName('')
    setShared(false)
    setMissing(false)
    create.reset()
    onClose()
  }

  const submit = (): void => {
    const parsed = filterNameSchema.safeParse(name)
    if (create.isPending) {
      return
    }
    if (!parsed.success) {
      setMissing(true)

      return
    }
    setMissing(false)
    create.mutate(
      {
        name: parsed.data,
        projectId: scope.projectId,
        query: queryToSave(scope.filters.filters, scope.projectId),
        shared: canShare && shared,
      },
      { onSuccess: close },
    )
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={t('list.saved.dialog.title')}
      confirmLabel={t('list.saved.dialog.submit')}
      loading={create.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <form
        noValidate
        className={classes['form']}
        onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
          event.preventDefault()
          submit()
        }}
      >
        <TextField
          label={t('list.saved.dialog.name')}
          autoComplete="off"
          maxLength={FILTER_NAME_MAX}
          data-autofocus
          value={name}
          error={missing ? t('list.saved.dialog.nameMissing') : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setName(event.currentTarget.value)
          }
        />
        {canShare && (
          <CheckField
            label={t('list.saved.dialog.share')}
            hint={t('list.saved.dialog.shareHint')}
            checked={shared}
            onChange={setShared}
          />
        )}
        {create.isError && <SavedFilterError error={create.error} />}
      </form>
    </ConfirmDialog>
  )
}
