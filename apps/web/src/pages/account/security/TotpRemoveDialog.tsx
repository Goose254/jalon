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
import { removeTotp } from '@/services/account/security.service'

/** Retrait de l'application d'authentification : confirmé par le mot de passe, refusé s'il reste le seul second facteur. */
export const TotpRemoveDialog = ({ onClose, onDone }: DialogProps): ReactElement => {
  const { t } = useTranslation('account')
  const failureText = useFailureText()
  const reauth = useReauth()
  const [password, setPassword] = useState<string>('')
  const mutation = useAccountMutation(removeTotp, { secret: true })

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
      title={t('totp.removeDialog.title')}
      confirmLabel={t('totp.removeDialog.confirm')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={onClose}
    >
      <CurrentPasswordForm
        lead={t('totp.removeDialog.lead')}
        value={password}
        onChange={(value: string): void => {
          setPassword(value)
          mutation.reset()
        }}
        onSubmit={submit}
        failure={failureText(mutation.error, { conflict: t('totp.removeDialog.lastFactor') })}
      />
    </ConfirmDialog>
  )
}
