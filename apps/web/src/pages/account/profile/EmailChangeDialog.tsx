// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { PasswordField } from '@/components/ui/atoms/fields/PasswordField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useRequestEmailChange } from '@/hooks/account/useProfileMutations'
import type { EmailChangeDialogProps } from '@/pages/account/profile/types'
import classes from '@/pages/account/security/Security.module.css'
import { useFailureText } from '@/pages/account/security/useFailureText'
import { emailFormSchema } from '@/schemas/account/profile.schemas'
import { classifyAccountFailure } from '@/services/account/failure.utils'

/**
 * Changement d'adresse : la nouvelle adresse et le mot de passe actuel. La réponse est la même que l'adresse soit libre
 * ou non : l'écran ne dit jamais si elle appartient déjà à un compte.
 */
export const EmailChangeDialog = ({ onClose }: EmailChangeDialogProps): ReactElement => {
  const { t } = useTranslation('account')
  const failureText = useFailureText()
  const mutation = useRequestEmailChange()
  const [newEmail, setNewEmail] = useState<string>('')
  const [password, setPassword] = useState<string>('')
  const [problems, setProblems] = useState<{ email: boolean; password: boolean }>({
    email: false,
    password: false,
  })
  const sent: boolean = mutation.isSuccess

  const submit = (): void => {
    const parsed = emailFormSchema.safeParse({ currentPassword: password, newEmail })
    if (!parsed.success) {
      setProblems({
        email: parsed.error.issues.some(
          (issue: { message: string }): boolean => issue.message === 'emailInvalid',
        ),
        password: parsed.error.issues.some(
          (issue: { message: string }): boolean => issue.message === 'currentRequired',
        ),
      })

      return
    }
    setProblems({ email: false, password: false })
    mutation.mutate(parsed.data)
  }
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    submit()
  }
  const failure: string | null = failureText(mutation.error, {
    conflict: t('profile.email.dialog.mailUnconfigured'),
  })
  const wrongPassword: boolean = classifyAccountFailure(mutation.error) === 'wrongPassword'

  return (
    <ConfirmDialog
      opened
      title={t('profile.email.dialog.title')}
      confirmLabel={t('profile.email.dialog.submit')}
      cancelLabel={sent ? t('profile.email.dialog.close') : t('profile.email.dialog.cancel')}
      hideConfirm={sent}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={onClose}
    >
      {sent ? (
        <InlineAlert tone="ok">{t('profile.email.dialog.neutral')}</InlineAlert>
      ) : (
        <form
          noValidate
          className={classes['dialog']}
          onSubmit={handleSubmit}
        >
          <p className={classes['dialogLead']}>{t('profile.email.dialog.lead')}</p>
          {failure !== null && !wrongPassword && <InlineAlert tone="danger">{failure}</InlineAlert>}
          <TextField
            autoFocus
            type="email"
            autoComplete="email"
            label={t('profile.email.dialog.newEmail')}
            maxLength={254}
            value={newEmail}
            error={problems.email ? t('profile.email.dialog.problems.emailInvalid') : null}
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              setNewEmail(event.currentTarget.value)
              setProblems({ ...problems, email: false })
            }}
          />
          <PasswordField
            autoComplete="current-password"
            label={t('currentPassword.label')}
            value={password}
            error={
              problems.password
                ? t('profile.email.dialog.problems.currentRequired')
                : wrongPassword
                  ? t('errors.wrongPassword')
                  : null
            }
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              setPassword(event.currentTarget.value)
              setProblems({ ...problems, password: false })
              mutation.reset()
            }}
          />
        </form>
      )}
    </ConfirmDialog>
  )
}
