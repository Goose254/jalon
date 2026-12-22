// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useRecurrenceMutations } from '@/hooks/recurrences/useRecurrenceMutations'
import type { DeleteRecurrenceDialogProps } from '@/pages/projects/settings/recurrences/recurrences.types'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'

/** Suppression d'une récurrence : son journal part avec elle, les tickets déjà créés restent. */
export const DeleteRecurrenceDialog = ({
  projectId,
  recurrence,
  opened,
  onClose,
}: DeleteRecurrenceDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { remove } = useRecurrenceMutations(projectId)

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('recurrences.deleteDialog.title', { name: recurrence?.name ?? '' })}
      confirmLabel={t('common.delete')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (recurrence !== null) {
          remove.mutate(recurrence.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('recurrences.deleteDialog.text')}</p>
        {remove.isError && <DefinitionError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
