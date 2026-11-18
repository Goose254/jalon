// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useGrantMutations } from '@/hooks/integrations/useServiceAccounts'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { RemoveGrantDialogProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { IntegrationError } from '@/pages/integrations/IntegrationError'
import { roleLabel } from '@/utils/roleLabels'

/** Retrait d'un accord : le compte perd ce rôle sur le projet ou l'espace, ses jetons n'y accèdent plus. */
export const RemoveGrantDialog = ({
  accountId,
  grant,
  opened,
  onClose,
}: RemoveGrantDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { remove } = useGrantMutations()
  const target = grant?.project ?? grant?.space ?? null

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('grants.remove.title')}
      confirmLabel={t('grants.remove.confirm')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (grant !== null && !remove.isPending) {
          remove.mutate({ accountId, bindingId: grant.id }, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>
          {t('grants.remove.text', {
            role: grant === null ? '' : roleLabel(grant.role),
            target: target === null ? '' : `${target.key} - ${target.name}`,
          })}
        </p>
        {remove.isError && <IntegrationError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
