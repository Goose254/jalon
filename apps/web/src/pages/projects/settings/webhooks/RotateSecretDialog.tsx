// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useWebhookMutations } from '@/hooks/integrations/useWebhooks'
import { IntegrationError } from '@/pages/integrations/IntegrationError'
import { WebhookSecretDialog } from '@/pages/projects/settings/webhooks/WebhookSecretDialog'
import classes from '@/pages/projects/settings/webhooks/Webhooks.module.css'
import type { RotateSecretDialogProps } from '@/pages/projects/settings/webhooks/webhooks.types'
import type { WebhookWithSecret } from '@/types/integrations/webhooks.types'

/** Rotation du secret de signature : l'ancien cesse de valoir aussitôt, le nouveau est montré une seule fois. */
export const RotateSecretDialog = ({
  projectId,
  webhook,
  opened,
  onClose,
}: RotateSecretDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { rotate } = useWebhookMutations(projectId)
  const [secret, setSecret] = useState<string | null>(null)

  const close = (): void => {
    rotate.reset()
    onClose()
  }

  return (
    <>
      <ConfirmDialog
        opened={opened}
        tone="danger"
        title={t('webhooks.rotate.title', { name: webhook?.name ?? '' })}
        confirmLabel={t('webhooks.rotate.confirm')}
        loading={rotate.isPending}
        onConfirm={(): void => {
          if (webhook !== null && !rotate.isPending) {
            rotate.mutate(webhook.id, {
              onSuccess: (rotated: WebhookWithSecret): void => {
                setSecret(rotated.secret)
                close()
              },
            })
          }
        }}
        onCancel={close}
      >
        <Box className={classes['form']}>
          <p className={classes['note']}>{t('webhooks.rotate.text')}</p>
          {rotate.isError && <IntegrationError error={rotate.error} />}
        </Box>
      </ConfirmDialog>
      <WebhookSecretDialog
        secret={secret}
        onClose={(): void => setSecret(null)}
      />
    </>
  )
}
