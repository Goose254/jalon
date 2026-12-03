// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAccountMutation } from '@/hooks/account/useAccountMutation'
import { CurrentPasswordForm } from '@/pages/account/security/CurrentPasswordForm'
import type { IdentityDialogProps } from '@/pages/account/security/types'
import { useFailureText } from '@/pages/account/security/useFailureText'
import { goToProvider, startIdentityLink } from '@/services/account/identity.service'

/** Début de l'association : le mot de passe actuel, puis le navigateur part chez le fournisseur. */
export const IdentityLinkDialog = ({ label, onClose }: IdentityDialogProps): ReactElement => {
  const { t } = useTranslation('account')
  const failureText = useFailureText()
  const [password, setPassword] = useState<string>('')
  const mutation = useAccountMutation(startIdentityLink, { secret: true })

  const submit = (): void => {
    if (password === '') {
      return
    }
    mutation.mutate(password, { onSuccess: (url: string): void => goToProvider(url) })
  }

  return (
    <ConfirmDialog
      opened
      title={t('identity.linkDialog.title', { label })}
      confirmLabel={t('identity.linkDialog.confirm', { label })}
      loading={mutation.isPending || mutation.isSuccess}
      onConfirm={submit}
      onCancel={onClose}
    >
      <CurrentPasswordForm
        lead={t('identity.linkDialog.lead', { label })}
        value={password}
        onChange={(value: string): void => {
          setPassword(value)
          mutation.reset()
        }}
        onSubmit={submit}
        passwordOnly
        failure={failureText(mutation.error, {
          conflict: t('identity.linkDialog.already', { label }),
        })}
      />
    </ConfirmDialog>
  )
}
