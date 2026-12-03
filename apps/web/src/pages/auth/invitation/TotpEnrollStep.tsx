// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Group, Stack, Text } from '@mantine/core'
import { useMutation, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { CodeField } from '@/components/ui/atoms/fields/CodeField'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { QrCode } from '@/components/ui/molecules/security/QrCode'
import { SecretKeyBox } from '@/components/ui/molecules/security/SecretKeyBox'
import { useTotpEnrollment, type TotpEnrollmentState } from '@/pages/auth/hooks/useTotpEnrollment'
import type { EnrollStepProps } from '@/pages/auth/invitation/types'
import { pickFailureMessage } from '@/pages/auth/utils/failure.utils'
import { isTotpCode } from '@/schemas/auth/login.schemas'
import { confirmTotpEnrollment } from '@/services/auth/enrollment.service'
import { classifyFailure } from '@/services/auth/failure.utils'
import type { RecoveryCodes } from '@/types/auth/enrollment.types'
import type { AuthFailureKind } from '@/types/auth/failure.types'

/** Enrôlement de l'application d'authentification : code QR, clé à saisir à la main, puis premier code. */
export const TotpEnrollStep = ({ onEnrolled, onExpired }: EnrollStepProps): ReactElement => {
  const { t } = useTranslation('auth')
  const started: TotpEnrollmentState = useTotpEnrollment(onExpired)
  const [code, setCode] = useState<string>('')
  const [incomplete, setIncomplete] = useState<boolean>(false)
  // Le champ est remonté après un refus pour vider les cases et y ramener le focus.
  const [fieldKey, setFieldKey] = useState<number>(0)
  const confirm: UseMutationResult<RecoveryCodes, Error, string> = useMutation<
    RecoveryCodes,
    Error,
    string
  >({
    mutationFn: confirmTotpEnrollment,
    onSuccess: (result: RecoveryCodes): void => onEnrolled(result.recoveryCodes),
    onError: (error: Error): void => {
      if (classifyFailure(error) === 'unauthorized') {
        onExpired()

        return
      }
      setCode('')
      setFieldKey((key: number): number => key + 1)
    },
  })
  const failure: AuthFailureKind | null = confirm.isError ? classifyFailure(confirm.error) : null
  const alertText: string | null = incomplete
    ? t('invitation.totp.incomplete')
    : started.failed
      ? t('invitation.totp.loadFailed')
      : pickFailureMessage(failure, {
          refused: t('invitation.totp.invalid'),
          throttled: t('errors.throttled'),
          other: t('errors.unknown'),
        })

  const send = (value: string): void => {
    if (started.enrollment === null) {
      return
    }
    if (!isTotpCode(value)) {
      setIncomplete(true)

      return
    }
    setIncomplete(false)
    confirm.mutate(value)
  }

  return (
    <Stack gap="1.25rem">
      {alertText && <InlineAlert tone="danger">{alertText}</InlineAlert>}
      {started.failed && (
        <DefaultButton onClick={started.retry}>{t('invitation.retry')}</DefaultButton>
      )}
      <Group
        align="flex-start"
        gap="lg"
        wrap="nowrap"
        mih="11.75rem"
      >
        {started.enrollment ? (
          <>
            <QrCode
              value={started.enrollment.otpauthUri}
              label={t('invitation.totp.qr')}
            />
            <Stack
              gap="sm"
              miw={0}
              flex={1}
            >
              <Text
                size="sm"
                c="dimmed"
              >
                {t('invitation.totp.manual')}
              </Text>
              <SecretKeyBox
                value={started.enrollment.secret}
                labels={{
                  copy: t('invitation.totp.copyKey'),
                  copied: t('invitation.totp.keyCopied'),
                }}
              />
            </Stack>
          </>
        ) : (
          !started.failed && (
            <LoadingState
              variant="section"
              label={t('invitation.totp.loading')}
            />
          )
        )}
      </Group>
      <Stack gap="xs">
        <Text
          size="sm"
          fw={600}
        >
          {t('invitation.totp.code')}
        </Text>
        <CodeField
          key={fieldKey}
          autoFocus
          label={t('invitation.totp.code')}
          value={code}
          error={alertText !== null}
          disabled={confirm.isPending}
          onChange={(value: string): void => {
            setCode(value)
            setIncomplete(false)
          }}
          onComplete={send}
        />
      </Stack>
      <PrimaryButton
        fullWidth
        disabled={confirm.isPending || started.enrollment === null}
        onClick={(): void => send(code)}
      >
        {t('invitation.totp.submit')}
      </PrimaryButton>
    </Stack>
  )
}
