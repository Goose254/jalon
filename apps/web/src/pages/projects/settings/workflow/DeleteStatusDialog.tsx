// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useStatusMutations } from '@/hooks/workflow/useWorkflowMutations'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import type { DeleteStatusDialogProps } from '@/pages/projects/settings/workflow/workflow.types'
import type { IssueStatus } from '@/types/workflow/workflow.types'

/** Suppression d'un statut : dit que c'est immédiat et définitif, et demande où vont ses tickets quand il en contient. */
export const DeleteStatusDialog = ({
  projectId,
  status,
  others,
  opened,
  onClose,
}: DeleteStatusDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { remove } = useStatusMutations(projectId)
  const [target, setTarget] = useState<string>('')
  const [missing, setMissing] = useState<boolean>(false)
  const count: number = status?.issueCount ?? 0

  const close = (): void => {
    setTarget('')
    setMissing(false)
    remove.reset()
    onClose()
  }

  const submit = (): void => {
    if (status === null) {
      return
    }
    if (count > 0 && target === '') {
      setMissing(true)

      return
    }
    setMissing(false)
    remove.mutate({ id: status.id, ...(count > 0 ? { moveTo: target } : {}) }, { onSuccess: close })
  }

  const options: SelectOption[] = [
    { value: '', label: t('workflow.statuses.deleteDialog.choose') },
    ...others.map((other: IssueStatus): SelectOption => ({ value: other.id, label: other.name })),
  ]

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('workflow.statuses.deleteDialog.title', { name: status?.name ?? '' })}
      confirmLabel={t('common.delete')}
      loading={remove.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('workflow.statuses.deleteDialog.live')}</p>
        <p className={classes['note']}>{t('workflow.statuses.deleteDialog.transitions')}</p>
        {count > 0 && (
          <SelectField
            label={t('workflow.statuses.deleteDialog.moveTo', { count })}
            options={options}
            value={target}
            error={missing ? t('workflow.statuses.deleteDialog.moveToMissing') : undefined}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              setTarget(event.currentTarget.value)
            }
          />
        )}
        {remove.isError && <DefinitionError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
