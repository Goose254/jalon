// -- Imports bibliothèques --
import { useEffect, useId, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Stack } from '@mantine/core'
import { useMutation, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { PasskeyWaiting } from '@/components/ui/molecules/auth/PasskeyWaiting'
import type { EnrollStepProps } from '@/pages/auth/invitation/types'
import { focusElementById } from '@/pages/auth/utils/focus.utils'
import { enrollPasskey } from '@/services/auth/enrollment.service'
import { classifyFailure } from '@/services/auth/failure.utils'
import type { RecoveryCodes } from '@/types/auth/enrollment.types'
import type { AuthFailureKind } from '@/types/auth/failure.types'

/** Enrôlement d'une clé d'accès : le bouton ouvre l'invite du navigateur, qui est un dialogue système. */
export const PasskeyEnrollStep = ({ onEnrolled, onExpired }: EnrollStepProps): ReactElement => {
  const { t } = useTranslation('auth')
  const buttonId: string = useId()
  const enroll: UseMutationResult<RecoveryCodes, Error, void> = useMutation<
    RecoveryCodes,
    Error,
    void
  >({
    mutationFn: enrollPasskey,
    onSuccess: (result: RecoveryCodes): void => onEnrolled(result.recoveryCodes),
    onError: (error: Error): void => {
      if (classifyFailure(error) === 'unauthorized') {
        onExpired()
      }
    },
  })
  const failure: AuthFailureKind | null = enroll.isError ? classifyFailure(enroll.error) : null
  const alertText: string | null =
    failure === null || failure === 'unauthorized'
      ? null
      : failure === 'conflict'
        ? t('invitation.passkey.duplicate')
        : failure === 'throttled'
          ? t('errors.throttled')
          : t('invitation.passkey.failed')

  useEffect((): void => {
    if (failure !== null && !enroll.isPending) {
      focusElementById(buttonId)
    }
  }, [failure, enroll.isPending, buttonId])

  return (
    <Stack gap="1.25rem">
      {alertText && <InlineAlert tone="danger">{alertText}</InlineAlert>}
      <PasskeyWaiting
        title={t('invitation.passkey.waitingTitle')}
        text={t('invitation.passkey.waitingText')}
      />
      <PrimaryButton
        id={buttonId}
        autoFocus
        fullWidth
        disabled={enroll.isPending}
        onClick={(): void => enroll.mutate()}
      >
        {failure === null ? t('invitation.passkey.start') : t('invitation.passkey.retry')}
      </PrimaryButton>
    </Stack>
  )
}
