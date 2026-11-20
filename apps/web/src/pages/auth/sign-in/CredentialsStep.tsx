// -- Imports bibliothèques --
import { useId, useState, type ChangeEvent, type SubmitEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Stack } from '@mantine/core'
import { useMutation, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { PasswordField } from '@/components/ui/atoms/fields/PasswordField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { AuthDivider } from '@/components/ui/molecules/auth/AuthDivider'
import { useSsoLabel } from '@/pages/auth/hooks/useSsoLabel'
import type { CredentialsStepProps } from '@/pages/auth/sign-in/types'
import { pickFailureMessage } from '@/pages/auth/utils/failure.utils'
import { focusElementById } from '@/pages/auth/utils/focus.utils'
import { checkEmail, checkLoginPassword } from '@/schemas/auth/login.schemas'
import { classifyFailure } from '@/services/auth/failure.utils'
import { startOidcSignIn, submitCredentials } from '@/services/auth/login.service'
import type { AuthFailureKind } from '@/types/auth/failure.types'
import type { LoginCredentials, LoginResponse } from '@/types/auth/login.types'

/** Premier pas de la connexion : GitLab en action principale, puis l'adresse et le mot de passe. */
export const CredentialsStep = ({
  gitlab,
  expired,
  onFactors,
}: CredentialsStepProps): ReactElement => {
  const { t } = useTranslation('auth')
  const ssoLabel: string = useSsoLabel()
  const emailId: string = useId()
  const passwordId: string = useId()
  const [email, setEmail] = useState<string>('')
  const [password, setPassword] = useState<string>('')
  const [emailProblem, setEmailProblem] = useState<boolean>(false)
  const [passwordProblem, setPasswordProblem] = useState<boolean>(false)
  const login: UseMutationResult<LoginResponse, Error, LoginCredentials> = useMutation<
    LoginResponse,
    Error,
    LoginCredentials
  >({
    mutationFn: submitCredentials,
    onSuccess: (response: LoginResponse): void => {
      setPassword('')
      onFactors(response.factors)
    },
    onError: (): void => focusElementById(passwordId),
  })
  const failure: AuthFailureKind | null = login.isError ? classifyFailure(login.error) : null
  const refused: boolean = failure === 'unauthorized' || failure === 'rejected'
  const alertText: string | null = pickFailureMessage(failure, {
    refused: t('signIn.invalid'),
    throttled: t('errors.throttled'),
    other: t('errors.unknown'),
  })
  const SubmitButton: typeof PrimaryButton = gitlab ? DefaultButton : PrimaryButton

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const missingEmail: boolean = checkEmail(email) !== null
    const missingPassword: boolean = checkLoginPassword(password) !== null
    setEmailProblem(missingEmail)
    setPasswordProblem(missingPassword)
    if (missingEmail || missingPassword) {
      focusElementById(missingEmail ? emailId : passwordId)

      return
    }
    login.mutate({ email: email.trim(), password })
  }

  return (
    <>
      {gitlab && (
        <>
          <PrimaryButton
            fullWidth
            leftSection={<Icon name="gitlab" />}
            onClick={(): void => startOidcSignIn()}
          >
            {t('signIn.ssoButton', { label: ssoLabel })}
          </PrimaryButton>
          <AuthDivider>{t('signIn.divider')}</AuthDivider>
        </>
      )}
      <form
        noValidate
        onSubmit={handleSubmit}
      >
        <Stack gap="1.25rem">
          {expired && !alertText && <InlineAlert tone="warn">{t('signIn.expired')}</InlineAlert>}
          {alertText && <InlineAlert tone="danger">{alertText}</InlineAlert>}
          <TextField
            id={emailId}
            type="email"
            inputMode="email"
            autoComplete="username"
            autoFocus
            label={t('signIn.email.label')}
            placeholder={t('signIn.email.placeholder')}
            value={email}
            error={emailProblem ? t('signIn.email.required') : refused}
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              setEmail(event.currentTarget.value)
              setEmailProblem(false)
            }}
          />
          <PasswordField
            id={passwordId}
            autoComplete="current-password"
            label={t('signIn.password.label')}
            value={password}
            error={passwordProblem ? t('signIn.password.required') : refused}
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              setPassword(event.currentTarget.value)
              setPasswordProblem(false)
            }}
          />
          <SubmitButton
            type="submit"
            fullWidth
            disabled={login.isPending}
          >
            {t('signIn.submit')}
          </SubmitButton>
        </Stack>
      </form>
    </>
  )
}
