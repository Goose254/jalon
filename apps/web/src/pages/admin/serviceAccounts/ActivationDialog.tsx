// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useServiceAccountMutations } from '@/hooks/integrations/useServiceAccounts'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { AccountDialogProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { IntegrationError } from '@/pages/integrations/IntegrationError'

/** Désactivation ou réactivation d'un compte : désactivé, tous ses jetons cessent de servir aussitôt ; réactivé, ils servent de nouveau. */
export const ActivationDialog = ({
  account,
  opened,
  onClose,
}: AccountDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { deactivate, reactivate } = useServiceAccountMutations()
  const mutation = account.active ? deactivate : reactivate
  const key: 'deactivate' | 'reactivate' = account.active ? 'deactivate' : 'reactivate'

  const close = (): void => {
    deactivate.reset()
    reactivate.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone={account.active ? 'danger' : 'default'}
      title={t(`detail.${key}.title`, { name: account.name })}
      confirmLabel={t(`detail.${key}.confirm`)}
      loading={mutation.isPending}
      onConfirm={(): void => {
        if (!mutation.isPending) {
          mutation.mutate(account.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t(`detail.${key}.text`)}</p>
        {mutation.isError && <IntegrationError error={mutation.error} />}
      </Box>
    </ConfirmDialog>
  )
}
