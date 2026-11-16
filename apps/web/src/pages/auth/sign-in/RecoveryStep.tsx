// -- Imports bibliothèques --
import { useId, useState, type ChangeEvent, type SubmitEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Stack } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { useSecondFactorMutation } from '@/pages/auth/hooks/useSecondFactorMutation'
import type { FactorStepProps } from '@/pages/auth/sign-in/types'
import type { SecondFactorMutation } from '@/pages/auth/types'
import { pickFailureMessage } from '@/pages/auth/utils/failure.utils'
import { focusElementById } from '@/pages/auth/utils/focus.utils'
import { normalizeRecoveryCode } from '@/schemas/auth/login.schemas'
import { submitRecoveryCode } from '@/services/auth/login.service'

/** Second pas par l'un des dix codes de secours, chacun à usage unique. */
export const RecoveryStep = ({ onSuccess, onExpired }: FactorStepProps): ReactElement => {
  const { t } = useTranslation('auth')
  const fieldId: string = useId()
  const [code, setCode] = useState<string>('')
  const [missing, setMissing] = useState<boolean>(false)
  const mutation: SecondFactorMutation<string> = useSecondFactorMutation(submitRecoveryCode, {
    onSuccess,
    onExpired,
    onRefused: (): void => focusElementById(fieldId),
  })
  const alertText: string | null = pickFailureMessage(mutation.failure, {
    refused: t('signIn.second.recovery.invalid'),
    throttled: t('errors.throttled'),
    other: t('errors.unknown'),
  })

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const normalized: string = normalizeRecoveryCode(code)
    if (normalized === '') {
      setMissing(true)
      focusElementById(fieldId)

      return
    }
    mutation.submit(normalized)
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
    >
      <Stack gap="1.25rem">
        {alertText && <InlineAlert tone="danger">{alertText}</InlineAlert>}
        <TextField
          id={fieldId}
          mono
          autoFocus
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          label={t('signIn.second.recovery.label')}
          placeholder={t('signIn.second.recovery.placeholder')}
          value={code}
          error={missing ? t('signIn.second.recovery.required') : alertText !== null}
          onChange={(event: ChangeEvent<HTMLInputElement>): void => {
            setCode(event.currentTarget.value)
            setMissing(false)
          }}
        />
        <PrimaryButton
          type="submit"
          fullWidth
          disabled={mutation.isPending}
        >
          {t('signIn.second.recovery.submit')}
        </PrimaryButton>
      </Stack>
    </form>
  )
}
