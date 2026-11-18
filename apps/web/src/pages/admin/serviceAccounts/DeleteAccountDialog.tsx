// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useServiceAccountMutations } from '@/hooks/integrations/useServiceAccounts'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { AccountDialogProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { IntegrationError } from '@/pages/integrations/IntegrationError'

/**
 * Suppression d'un compte. Avec des jetons actifs, la boîte le dit et propose la suppression forcée, qui les
 * révoque ; elle exige alors de retaper le nom du compte.
 */
export const DeleteAccountDialog = ({
  account,
  opened,
  onClose,
  onDone,
}: AccountDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { remove } = useServiceAccountMutations()
  const [typed, setTyped] = useState<string>('')
  const forced: boolean = account.activeTokenCount > 0

  const close = (): void => {
    setTyped('')
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('detail.delete.title', { name: account.name })}
      confirmLabel={forced ? t('detail.delete.forceConfirm') : t('common.delete')}
      confirmDisabled={forced && typed.trim() !== account.name}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (!remove.isPending) {
          remove.mutate(
            { id: account.id, force: forced },
            {
              onSuccess: (): void => {
                close()
                onDone?.()
              },
            },
          )
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('detail.delete.text')}</p>
        {forced && (
          <>
            <InlineAlert tone="warn">
              {t('detail.delete.activeTokens', { count: account.activeTokenCount })}
            </InlineAlert>
            <TextField
              label={t('detail.delete.typeName', { name: account.name })}
              autoComplete="off"
              value={typed}
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                setTyped(event.currentTarget.value)
              }
            />
          </>
        )}
        {remove.isError && <IntegrationError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
