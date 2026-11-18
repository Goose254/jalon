// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAutomationMutations } from '@/hooks/gitlab/useAutomations'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import { AutomationSentence } from '@/pages/projects/settings/gitlab/automations/AutomationSentence'
import type { DeleteAutomationDialogProps } from '@/pages/projects/settings/gitlab/automations/automations.types'

/** Suppression d'une règle : rappelle ce qu'elle faisait ; les tickets déjà déplacés restent où ils sont. */
export const DeleteAutomationDialog = ({
  projectId,
  automation,
  opened,
  onClose,
}: DeleteAutomationDialogProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const { remove } = useAutomationMutations(projectId)

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('automations.delete.title')}
      confirmLabel={t('common.delete')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (automation !== null && !remove.isPending) {
          remove.mutate(automation.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        {automation !== null && <AutomationSentence automation={automation} />}
        <p className={classes['note']}>{t('automations.delete.text')}</p>
        {remove.isError && <GitlabError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
