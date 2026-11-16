// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Stack } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { CodeField } from '@/components/ui/atoms/fields/CodeField'
import { useSecondFactorMutation } from '@/pages/auth/hooks/useSecondFactorMutation'
import type { FactorStepProps } from '@/pages/auth/sign-in/types'
import type { SecondFactorMutation } from '@/pages/auth/types'
import { pickFailureMessage } from '@/pages/auth/utils/failure.utils'
import { isTotpCode } from '@/schemas/auth/login.schemas'
import { submitTotpCode } from '@/services/auth/login.service'

/** Second pas par le code à six chiffres de l'application d'authentification. */
export const TotpStep = ({ onSuccess, onExpired }: FactorStepProps): ReactElement => {
  const { t } = useTranslation('auth')
  const [code, setCode] = useState<string>('')
  const [incomplete, setIncomplete] = useState<boolean>(false)
  // Le champ est remonté après un refus pour vider les cases et y ramener le focus.
  const [fieldKey, setFieldKey] = useState<number>(0)
  const mutation: SecondFactorMutation<string> = useSecondFactorMutation(submitTotpCode, {
    onSuccess,
    onExpired,
    onRefused: (): void => {
      setCode('')
      setFieldKey((key: number): number => key + 1)
    },
  })
  const alertText: string | null = incomplete
    ? t('signIn.second.totp.incomplete')
    : pickFailureMessage(mutation.failure, {
        refused: t('signIn.second.totp.invalid'),
        throttled: t('errors.throttled'),
        other: t('errors.unknown'),
      })

  const send = (value: string): void => {
    if (!isTotpCode(value)) {
      setIncomplete(true)

      return
    }
    setIncomplete(false)
    mutation.submit(value)
  }

  return (
    <Stack gap="1.25rem">
      {alertText && <InlineAlert tone="danger">{alertText}</InlineAlert>}
      <CodeField
        key={fieldKey}
        autoFocus
        label={t('signIn.second.totp.group')}
        value={code}
        error={alertText !== null}
        disabled={mutation.isPending}
        onChange={(value: string): void => {
          setCode(value)
          setIncomplete(false)
        }}
        onComplete={send}
      />
      <PrimaryButton
        fullWidth
        disabled={mutation.isPending}
        onClick={(): void => send(code)}
      >
        {t('signIn.second.totp.submit')}
      </PrimaryButton>
    </Stack>
  )
}
