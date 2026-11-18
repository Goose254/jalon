// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useTokenMutations } from '@/hooks/integrations/useServiceAccounts'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { RevokeTokenDialogProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { IntegrationError } from '@/pages/integrations/IntegrationError'

/** Révocation d'un jeton : immédiate et définitive, l'application qui s'en sert reçoit des refus aussitôt. */
export const RevokeTokenDialog = ({
  accountId,
  token,
  opened,
  onClose,
}: RevokeTokenDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { revoke } = useTokenMutations()

  const close = (): void => {
    revoke.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('tokens.revoke.title', { name: token?.name ?? '' })}
      confirmLabel={t('tokens.revoke.confirm')}
      loading={revoke.isPending}
      onConfirm={(): void => {
        if (token !== null && !revoke.isPending) {
          revoke.mutate({ accountId, tokenId: token.id }, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('tokens.revoke.text')}</p>
        {revoke.isError && <IntegrationError error={revoke.error} />}
      </Box>
    </ConfirmDialog>
  )
}
