// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useTypeMutations } from '@/hooks/workflow/useWorkflowMutations'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import type { DeleteTypeDialogProps } from '@/pages/projects/settings/workflow/workflow.types'

/** Suppression d'un type : refusée tant que des tickets le portent, définitive sinon. */
export const DeleteTypeDialog = ({
  projectId,
  type,
  opened,
  onClose,
}: DeleteTypeDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { remove } = useTypeMutations(projectId)

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('workflow.types.deleteDialog.title', { name: type?.name ?? '' })}
      confirmLabel={t('common.delete')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (type !== null) {
          remove.mutate(type.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('workflow.types.deleteDialog.live')}</p>
        {remove.isError && <DefinitionError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
