// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useWebhookMutations } from '@/hooks/integrations/useWebhooks'
import { IntegrationError } from '@/pages/integrations/IntegrationError'
import classes from '@/pages/projects/settings/webhooks/Webhooks.module.css'
import type { DeleteWebhookDialogProps } from '@/pages/projects/settings/webhooks/webhooks.types'

/** Suppression d'un webhook : ses livraisons partent avec lui. */
export const DeleteWebhookDialog = ({
  projectId,
  webhook,
  opened,
  onClose,
}: DeleteWebhookDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { remove } = useWebhookMutations(projectId)

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('webhooks.delete.title', { name: webhook?.name ?? '' })}
      confirmLabel={t('common.delete')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (webhook !== null && !remove.isPending) {
          remove.mutate(webhook.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('webhooks.delete.text')}</p>
        {remove.isError && <IntegrationError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
