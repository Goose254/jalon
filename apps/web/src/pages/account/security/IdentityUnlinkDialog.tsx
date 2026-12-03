// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAccountMutation } from '@/hooks/account/useAccountMutation'
import { useReauth } from '@/hooks/account/useReauth'
import { CurrentPasswordForm } from '@/pages/account/security/CurrentPasswordForm'
import type { IdentityUnlinkDialogProps } from '@/pages/account/security/types'
import { useFailureText } from '@/pages/account/security/useFailureText'
import { removeIdentity } from '@/services/account/identity.service'

/** Dissociation : confirmée par le mot de passe, refusée quand le compte n'aurait plus aucun moyen de se connecter. */
export const IdentityUnlinkDialog = ({
  label,
  onClose,
  onDone,
}: IdentityUnlinkDialogProps): ReactElement => {
  const { t } = useTranslation('account')
  const failureText = useFailureText()
  const reauth = useReauth()
  const [password, setPassword] = useState<string>('')
  const mutation = useAccountMutation(removeIdentity, { secret: true })

  const submit = (): void => {
    if (!reauth.canSubmit(password)) {
      return
    }
    mutation.mutate(reauth.proof(password), { onSuccess: onDone })
  }

  return (
    <ConfirmDialog
      opened
      tone="danger"
      title={t('identity.unlinkDialog.title', { label })}
      confirmLabel={t('identity.unlinkDialog.confirm')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={onClose}
    >
      <CurrentPasswordForm
        lead={t('identity.unlinkDialog.lead', { label })}
        value={password}
        onChange={(value: string): void => {
          setPassword(value)
          mutation.reset()
        }}
        onSubmit={submit}
        failure={failureText(mutation.error, { conflict: t('identity.unlinkDialog.lastMethod') })}
      />
    </ConfirmDialog>
  )
}
