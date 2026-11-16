// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAccountMutation } from '@/hooks/account/useAccountMutation'
import classes from '@/pages/account/security/Security.module.css'
import type { PasskeyRemoveDialogProps } from '@/pages/account/security/types'
import { useFailureText } from '@/pages/account/security/useFailureText'
import { removePasskey } from '@/services/account/passkeys.service'

/** Retrait d'une clé d'accès, après confirmation ; un 409 dit qu'elle est la dernière seconde vérification. */
export const PasskeyRemoveDialog = ({
  id,
  name,
  onClose,
  onDone,
}: PasskeyRemoveDialogProps): ReactElement => {
  const { t } = useTranslation('account')
  const failureText = useFailureText()
  const mutation = useAccountMutation(removePasskey)
  const failure: string | null = failureText(mutation.error, {
    conflict: t('passkeys.removeDialog.lastFactor'),
  })

  return (
    <ConfirmDialog
      opened
      tone="danger"
      title={t('passkeys.removeDialog.title')}
      confirmLabel={t('passkeys.removeDialog.confirm')}
      loading={mutation.isPending}
      onConfirm={(): void => mutation.mutate(id, { onSuccess: onDone })}
      onCancel={onClose}
    >
      <Box className={classes['dialog']}>
        <p className={classes['dialogLead']}>{t('passkeys.removeDialog.lead', { name })}</p>
        {failure && <InlineAlert tone="danger">{failure}</InlineAlert>}
      </Box>
    </ConfirmDialog>
  )
}
