// -- Imports bibliothèques --
import { useId, useState, type ChangeEvent, type SubmitEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Stack } from '@mantine/core'
import { useMutation, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { PasswordField } from '@/components/ui/atoms/fields/PasswordField'
import { PasswordStrengthMeter } from '@/components/ui/molecules/security/PasswordStrengthMeter'
import { RuleList } from '@/components/ui/molecules/security/RuleList'
import { getPasswordStrength } from '@/components/ui/molecules/security/utils/passwordStrength.utils'
import type { PasswordStrengthLevel } from '@/components/ui/molecules/types/security.types'
import type { NewPasswordStepProps } from '@/pages/auth/invitation/types'
import { focusElementById } from '@/pages/auth/utils/focus.utils'
import {
  checkNewPassword,
  parsePasswordRefusal,
  PASSWORD_MIN_LENGTH,
  type NewPasswordProblem,
} from '@/schemas/auth/enrollment.schemas'
import { ApiClientError } from '@/services/api/client'
import { setInvitationPassword } from '@/services/auth/enrollment.service'
import { classifyFailure } from '@/services/auth/failure.utils'
import type { PasswordRefusalReason } from '@/types/auth/enrollment.types'
import type { AuthFailureKind } from '@/types/auth/failure.types'

/** Choix du mot de passe : jauge de force à la saisie, 12 caractères minimum, refus du serveur rendus en phrases. */
export const NewPasswordStep = ({
  token,
  expired,
  onDone,
  onDead,
}: NewPasswordStepProps): ReactElement => {
  const { t } = useTranslation('auth')
  const passwordId: string = useId()
  const confirmId: string = useId()
  const [password, setPassword] = useState<string>('')
  const [confirmation, setConfirmation] = useState<string>('')
  const [problem, setProblem] = useState<NewPasswordProblem | null>(null)
  const mutation: UseMutationResult<unknown, Error, string> = useMutation<unknown, Error, string>({
    mutationFn: (value: string): Promise<unknown> => setInvitationPassword(token, value),
    onSuccess: (): void => {
      setPassword('')
      setConfirmation('')
      onDone()
    },
    onError: (error: Error): void => {
      if (classifyFailure(error) === 'notFound') {
        onDead()

        return
      }
      focusElementById(passwordId)
    },
  })
  const failure: AuthFailureKind | null = mutation.isError ? classifyFailure(mutation.error) : null
  const reason: PasswordRefusalReason | null =
    mutation.error instanceof ApiClientError ? parsePasswordRefusal(mutation.error.payload) : null
  const level: PasswordStrengthLevel = getPasswordStrength(password)
  const passwordError: string | null =
    problem === 'tooShort'
      ? t('invitation.password.problems.tooShort')
      : failure === 'rejected' && reason !== null
        ? t(`invitation.password.problems.${reason}`)
        : null
  const alertText: string | null =
    failure === 'throttled'
      ? t('errors.throttled')
      : failure !== null && failure !== 'rejected' && failure !== 'notFound'
        ? t('errors.unknown')
        : null

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const found: NewPasswordProblem | null = checkNewPassword(password, confirmation)
    setProblem(found)
    if (found !== null) {
      focusElementById(found === 'mismatch' ? confirmId : passwordId)

      return
    }
    mutation.mutate(password)
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
    >
      <Stack gap="1.25rem">
        {expired && !alertText && (
          <InlineAlert tone="warn">{t('invitation.password.expired')}</InlineAlert>
        )}
        {alertText && <InlineAlert tone="danger">{alertText}</InlineAlert>}
        <Stack gap="xs">
          <PasswordField
            id={passwordId}
            autoFocus
            autoComplete="new-password"
            label={t('invitation.password.label')}
            value={password}
            error={passwordError}
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              setPassword(event.currentTarget.value)
              setProblem(null)
              mutation.reset()
            }}
          />
          <PasswordStrengthMeter
            level={level}
            label={t(`invitation.password.strength.${level}`)}
            meterLabel={t('invitation.password.strength.meter')}
          />
          <RuleList
            items={[
              {
                label: t('invitation.password.rules.length'),
                met: password.length >= PASSWORD_MIN_LENGTH,
              },
              { label: t('invitation.password.rules.free'), met: true },
            ]}
          />
        </Stack>
        <PasswordField
          id={confirmId}
          autoComplete="new-password"
          label={t('invitation.password.confirm')}
          value={confirmation}
          error={problem === 'mismatch' ? t('invitation.password.problems.mismatch') : null}
          onChange={(event: ChangeEvent<HTMLInputElement>): void => {
            setConfirmation(event.currentTarget.value)
            setProblem(null)
          }}
        />
        <PrimaryButton
          type="submit"
          fullWidth
          disabled={mutation.isPending}
        >
          {t('invitation.password.submit')}
        </PrimaryButton>
      </Stack>
    </form>
  )
}
