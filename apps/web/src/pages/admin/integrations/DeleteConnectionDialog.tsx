// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useConnectionMutations } from '@/hooks/gitlab/useConnections'
import classes from '@/pages/admin/integrations/Integrations.module.css'
import type { DeleteConnectionDialogProps } from '@/pages/admin/integrations/integrations.types'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'

/** Suppression d'une connexion : dit ce qui part de Jalon et ce qui reste valable sur GitLab, et refuse tant que des projets l'utilisent. */
export const DeleteConnectionDialog = ({
  connection,
  opened,
  onClose,
}: DeleteConnectionDialogProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const { remove } = useConnectionMutations()
  const linked: number = connection?.linkCount ?? 0

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('admin.delete.title', { name: connection?.name ?? '' })}
      confirmLabel={t('common.delete')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (connection !== null && !remove.isPending) {
          remove.mutate(connection.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('admin.delete.text')}</p>
        {linked > 0 && (
          <p className={classes['note']}>{t('admin.delete.inUse', { count: linked })}</p>
        )}
        {remove.isError && <GitlabError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
