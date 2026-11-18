// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecretReveal } from '@/components/ui/molecules/security/SecretReveal'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import classes from '@/pages/projects/settings/webhooks/Webhooks.module.css'
import type { WebhookSecretDialogProps } from '@/pages/projects/settings/webhooks/webhooks.types'

/**
 * Secret de signature d'un webhook, montré une seule fois (à la création ou à la rotation). Il n'est tenu que par
 * l'appelant, effacé à la fermeture, qui n'a lieu qu'après la confirmation de sa copie. Deux lignes rappellent les
 * en-têtes et la chaîne signée.
 */
export const WebhookSecretDialog = ({
  secret,
  onClose,
}: WebhookSecretDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const [acknowledged, setAcknowledged] = useState<boolean>(false)

  const close = (): void => {
    setAcknowledged(false)
    onClose()
  }

  return (
    <ConfirmDialog
      opened={secret !== null}
      wide
      dismissible={false}
      title={t('webhooks.secret.title')}
      confirmLabel={t('common.close')}
      confirmDisabled={!acknowledged}
      onConfirm={close}
      onCancel={close}
    >
      <Box className={classes['form']}>
        {secret !== null && (
          <SecretReveal
            value={secret}
            acknowledged={acknowledged}
            onAcknowledge={setAcknowledged}
            labels={{
              field: t('webhooks.secret.field'),
              warning: t('webhooks.secret.warning'),
              copy: t('secret.copy'),
              copied: t('secret.copied'),
              unavailable: t('secret.unavailable'),
              acknowledge: t('webhooks.secret.acknowledge'),
            }}
          />
        )}
        <p className={classes['signing']}>
          <span>{t('webhooks.secret.headers')}</span>
          <span>{t('webhooks.secret.signed')}</span>
        </p>
      </Box>
    </ConfirmDialog>
  )
}
