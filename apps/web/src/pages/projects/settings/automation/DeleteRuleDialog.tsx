// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAutomationMutations } from '@/hooks/automation/useAutomationMutations'
import type { DeleteRuleDialogProps } from '@/pages/projects/settings/automation/automation.types'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'

/** Suppression d'une règle : son journal part avec elle, les changements déjà faits restent. */
export const DeleteRuleDialog = ({
  projectId,
  rule,
  opened,
  onClose,
}: DeleteRuleDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { remove } = useAutomationMutations(projectId)

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('automation.deleteDialog.title', { name: rule?.name ?? '' })}
      confirmLabel={t('common.delete')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (rule !== null) {
          remove.mutate(rule.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('automation.deleteDialog.text')}</p>
        {remove.isError && <DefinitionError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
