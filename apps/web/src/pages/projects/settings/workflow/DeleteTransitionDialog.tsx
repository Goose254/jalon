// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useTransitionMutations } from '@/hooks/workflow/useWorkflowMutations'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import type { DeleteTransitionDialogProps } from '@/pages/projects/settings/workflow/workflow.types'

/** Suppression d'une transition : le passage cesse tout de suite d'être possible pour tout le monde. */
export const DeleteTransitionDialog = ({
  projectId,
  transition,
  label,
  opened,
  onClose,
}: DeleteTransitionDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { remove } = useTransitionMutations(projectId)

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('workflow.transitions.deleteDialog.title', { name: transition?.name ?? '' })}
      confirmLabel={t('common.delete')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (transition !== null) {
          remove.mutate(transition.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{label}</p>
        <p className={classes['note']}>{t('workflow.transitions.deleteDialog.live')}</p>
        {remove.isError && <DefinitionError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
