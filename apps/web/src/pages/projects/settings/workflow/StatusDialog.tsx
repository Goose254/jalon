// -- Imports bibliothèques --
import { useState, type ChangeEvent, type SyntheticEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { ISSUE_STATUS_CATEGORIES, WIP_LIMIT_MAX, type IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useStatusMutations } from '@/hooks/workflow/useWorkflowMutations'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { definitionErrorKey } from '@/pages/projects/settings/shared/definitionError.utils'
import type { StatusDialogProps } from '@/pages/projects/settings/workflow/workflow.types'
import { WORKFLOW_NAME_MAX, workflowNameSchema } from '@/schemas/workflow/workflow.schemas'
import type { StatusChange } from '@/types/workflow/workflow.types'

/** Ajout d'un statut, ou nom et catégorie d'un statut existant. */
export const StatusDialog = ({
  projectId,
  status,
  opened,
  onClose,
}: StatusDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { create, update } = useStatusMutations(projectId)
  const [name, setName] = useState<string>(status?.name ?? '')
  const [category, setCategory] = useState<IssueStatusCategory>(status?.category ?? 'todo')
  const [wip, setWip] = useState<string>(status?.wipLimit?.toString() ?? '')
  const [wipInvalid, setWipInvalid] = useState<boolean>(false)
  const [missing, setMissing] = useState<boolean>(false)
  const mutation = status === null ? create : update
  const key = mutation.isError ? definitionErrorKey(mutation.error) : null

  const close = (): void => {
    setName(status?.name ?? '')
    setCategory(status?.category ?? 'todo')
    setWip(status?.wipLimit?.toString() ?? '')
    setWipInvalid(false)
    setMissing(false)
    create.reset()
    update.reset()
    onClose()
  }

  const submit = (): void => {
    const parsed = workflowNameSchema.safeParse(name)
    if (mutation.isPending) {
      return
    }
    if (!parsed.success) {
      setMissing(true)

      return
    }
    setMissing(false)
    // Une limite d'en-cours est un entier de 1 à `WIP_LIMIT_MAX` ; un champ vide la retire.
    const limit: number | null = wip.trim() === '' ? null : Number(wip)
    if (limit !== null && (!Number.isInteger(limit) || limit < 1 || limit > WIP_LIMIT_MAX)) {
      setWipInvalid(true)

      return
    }
    setWipInvalid(false)
    if (status === null) {
      create.mutate({ name: parsed.data, category }, { onSuccess: close })

      return
    }
    const change: StatusChange = {
      ...(parsed.data !== status.name ? { name: parsed.data } : {}),
      ...(category !== status.category ? { category } : {}),
      ...(limit !== status.wipLimit ? { wipLimit: limit } : {}),
    }
    if (Object.keys(change).length === 0) {
      close()

      return
    }
    update.mutate({ id: status.id, change }, { onSuccess: close })
  }

  const options: SelectOption[] = ISSUE_STATUS_CATEGORIES.map(
    (value: IssueStatusCategory): SelectOption => ({
      value,
      label: t(`workflow.categories.${value}`),
    }),
  )

  return (
    <ConfirmDialog
      opened={opened}
      title={
        status === null
          ? t('workflow.statuses.dialog.addTitle')
          : t('workflow.statuses.dialog.editTitle')
      }
      confirmLabel={status === null ? t('common.add') : t('common.save')}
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
        <TextField
          label={t('workflow.statuses.dialog.name')}
          autoComplete="off"
          maxLength={WORKFLOW_NAME_MAX}
          data-autofocus
          value={name}
          error={
            missing
              ? t('workflow.statuses.dialog.nameMissing')
              : key === 'name_taken'
                ? t('errors.name_taken')
                : undefined
          }
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setName(event.currentTarget.value)
          }
        />
        <SelectField
          label={t('workflow.statuses.dialog.category')}
          hint={t('workflow.statuses.dialog.categoryHint')}
          options={options}
          value={category}
          error={key === 'last_done_status' ? t('errors.last_done_status') : undefined}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setCategory(event.currentTarget.value as IssueStatusCategory)
          }
        />
        {status !== null && (
          <TextField
            label={t('workflow.statuses.dialog.wipLimit')}
            hint={t('workflow.statuses.dialog.wipLimitHint')}
            type="number"
            inputMode="numeric"
            min={1}
            max={WIP_LIMIT_MAX}
            value={wip}
            error={
              wipInvalid
                ? t('workflow.statuses.dialog.wipLimitInvalid', { max: WIP_LIMIT_MAX })
                : undefined
            }
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setWip(event.currentTarget.value)
            }
          />
        )}
        {status !== null && (
          <InlineAlert tone="info">{t('workflow.statuses.dialog.liveNote')}</InlineAlert>
        )}
        {mutation.isError && key !== 'name_taken' && key !== 'last_done_status' && (
          <DefinitionError error={mutation.error} />
        )}
      </form>
    </ConfirmDialog>
  )
}
