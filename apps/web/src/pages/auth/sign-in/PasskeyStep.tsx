// -- Imports bibliothèques --
import { useEffect, useId, useRef, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Stack } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { PasskeyWaiting } from '@/components/ui/molecules/auth/PasskeyWaiting'
import { useSecondFactorMutation } from '@/pages/auth/hooks/useSecondFactorMutation'
import type { FactorStepProps } from '@/pages/auth/sign-in/types'
import type { SecondFactorMutation } from '@/pages/auth/types'
import { focusElementById } from '@/pages/auth/utils/focus.utils'
import { signInWithPasskey } from '@/services/auth/login.service'

/** Second pas par clé d'accès : l'invite du navigateur s'ouvre d'elle-même, le bouton la relance. */
export const PasskeyStep = ({ onSuccess, onExpired }: FactorStepProps): ReactElement => {
  const { t } = useTranslation('auth')
  const retryId: string = useId()
  const started = useRef<boolean>(false)
  const mutation: SecondFactorMutation<void> = useSecondFactorMutation(signInWithPasskey, {
    onSuccess,
    onExpired,
  })
  const { submit, isPending, failure } = mutation

  useEffect((): void => {
    // Une seule invite à l'affichage, y compris quand React monte deux fois le composant en développement.
    if (!started.current) {
      started.current = true
      submit()
    }
  }, [submit])

  useEffect((): void => {
    if (failure !== null && !isPending) {
      focusElementById(retryId)
    }
  }, [failure, isPending, retryId])

  return (
    <Stack gap="1.25rem">
      {failure !== null && (
        <InlineAlert tone="danger">
          {failure === 'throttled' ? t('errors.throttled') : t('signIn.second.passkey.failed')}
        </InlineAlert>
      )}
      <PasskeyWaiting
        title={t('signIn.second.passkey.waitingTitle')}
        text={t('signIn.second.passkey.waitingText')}
      />
      <DefaultButton
        id={retryId}
        fullWidth
        disabled={isPending}
        onClick={(): void => submit()}
      >
        {t('signIn.second.passkey.retry')}
      </DefaultButton>
    </Stack>
  )
}
