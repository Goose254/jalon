// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Stack } from '@mantine/core'
import { useMutation, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { RecoveryCodeGrid } from '@/components/ui/molecules/security/RecoveryCodeGrid'
import { useCompleteSignIn } from '@/pages/auth/hooks/useCompleteSignIn'
import type { RecoveryCodesStepProps } from '@/pages/auth/invitation/types'
import { pickFailureMessage } from '@/pages/auth/utils/failure.utils'
import { completeEnrollment } from '@/services/auth/enrollment.service'
import { classifyFailure } from '@/services/auth/failure.utils'
import type { AuthFailureKind } from '@/types/auth/failure.types'

/** Codes de secours montrés une seule fois ; le bouton final reste éteint tant que la case n'est pas cochée. */
export const RecoveryCodesStep = ({
  factor,
  codes,
  onExpired,
  onCompleted,
}: RecoveryCodesStepProps): ReactElement => {
  const { t } = useTranslation('auth')
  const [saved, setSaved] = useState<boolean>(false)
  const completeSignIn: () => Promise<void> = useCompleteSignIn()
  const complete: UseMutationResult<unknown, Error, void> = useMutation<unknown, Error, void>({
    mutationFn: completeEnrollment,
    onSuccess: (): void => {
      if (onCompleted !== undefined) {
        onCompleted()

        return
      }
      void completeSignIn()
    },
    onError: (error: Error): void => {
      if (classifyFailure(error) === 'unauthorized') {
        onExpired()
      }
    },
  })
  const failure: AuthFailureKind | null = complete.isError ? classifyFailure(complete.error) : null
  const alertText: string | null =
    failure === 'unauthorized'
      ? null
      : pickFailureMessage(failure, {
          refused: t('errors.unknown'),
          throttled: t('errors.throttled'),
          other: t('errors.unknown'),
        })

  return (
    <Stack gap="1.25rem">
      <InlineAlert tone="ok">
        {factor === 'totp'
          ? t('invitation.codes.activatedTotp')
          : t('invitation.codes.activatedPasskey')}
      </InlineAlert>
      {alertText && <InlineAlert tone="danger">{alertText}</InlineAlert>}
      <RecoveryCodeGrid
        codes={codes}
        fileName={t('invitation.codes.fileName')}
        fileHeader={t('invitation.codes.fileHeader')}
        labels={{
          copy: t('invitation.codes.copy'),
          copied: t('invitation.codes.copied'),
          download: t('invitation.codes.download'),
          list: t('invitation.codes.list'),
        }}
      />
      <CheckField
        label={t('invitation.codes.saved')}
        checked={saved}
        onChange={setSaved}
      />
      <PrimaryButton
        fullWidth
        disabled={!saved || complete.isPending}
        onClick={(): void => complete.mutate()}
      >
        {t('invitation.codes.finish')}
      </PrimaryButton>
    </Stack>
  )
}
