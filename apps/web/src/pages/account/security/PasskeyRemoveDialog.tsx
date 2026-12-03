// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAccountMutation } from '@/hooks/account/useAccountMutation'
import { useReauth } from '@/hooks/account/useReauth'
import { CurrentPasswordForm } from '@/pages/account/security/CurrentPasswordForm'
import type { PasskeyRemoveDialogProps } from '@/pages/account/security/types'
import { useFailureText } from '@/pages/account/security/useFailureText'
import { removePasskey } from '@/services/account/passkeys.service'

/** Retrait d'une clé d'accès, confirmé par le mot de passe ; un 409 dit qu'elle est la dernière seconde vérification. */
export const PasskeyRemoveDialog = ({
  id,
  name,
  onClose,
  onDone,
}: PasskeyRemoveDialogProps): ReactElement => {
  const { t } = useTranslation('account')
  const failureText = useFailureText()
  const reauth = useReauth()
  const [password, setPassword] = useState<string>('')
  const mutation = useAccountMutation(removePasskey, { secret: true })

  const submit = (): void => {
    if (!reauth.canSubmit(password)) {
      return
    }
    mutation.mutate({ id, proof: reauth.proof(password) }, { onSuccess: onDone })
  }

  return (
    <ConfirmDialog
      opened
      tone="danger"
      title={t('passkeys.removeDialog.title')}
      confirmLabel={t('passkeys.removeDialog.confirm')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={onClose}
    >
      <CurrentPasswordForm
        lead={t('passkeys.removeDialog.lead', { name })}
        value={password}
        onChange={(value: string): void => {
          setPassword(value)
          mutation.reset()
        }}
        onSubmit={submit}
        failure={failureText(mutation.error, { conflict: t('passkeys.removeDialog.lastFactor') })}
      />
    </ConfirmDialog>
  )
}
