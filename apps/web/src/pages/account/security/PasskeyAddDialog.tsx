// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAccountMutation } from '@/hooks/account/useAccountMutation'
import { useReauth } from '@/hooks/account/useReauth'
import { CurrentPasswordForm } from '@/pages/account/security/CurrentPasswordForm'
import type { DialogProps } from '@/pages/account/security/types'
import { useFailureText } from '@/pages/account/security/useFailureText'
import { addPasskey } from '@/services/account/passkeys.service'

/** Ajout d'une clé d'accès, confirmé par le mot de passe : l'invite du navigateur s'ouvre après la confirmation. */
export const PasskeyAddDialog = ({ onClose, onDone }: DialogProps): ReactElement => {
  const { t } = useTranslation('account')
  const failureText = useFailureText()
  const reauth = useReauth()
  const [password, setPassword] = useState<string>('')
  const mutation = useAccountMutation(addPasskey, { secret: true })

  const submit = (): void => {
    if (!reauth.canSubmit(password) || mutation.isPending) {
      return
    }
    mutation.mutate(reauth.proof(password), { onSuccess: onDone })
  }

  return (
    <ConfirmDialog
      opened
      title={t('passkeys.addDialog.title')}
      confirmLabel={t('passkeys.addDialog.confirm')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={onClose}
    >
      <CurrentPasswordForm
        lead={t('passkeys.addDialog.lead')}
        value={password}
        onChange={(value: string): void => {
          setPassword(value)
          mutation.reset()
        }}
        onSubmit={submit}
        failure={failureText(mutation.error, {
          conflict: t('passkeys.duplicate'),
          rejected: t('passkeys.addFailed'),
          unknown: t('passkeys.addFailed'),
        })}
      />
    </ConfirmDialog>
  )
}
