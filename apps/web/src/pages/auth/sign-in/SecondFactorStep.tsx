// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { AuthLinks } from '@/components/ui/molecules/auth/AuthLinks'
import type { AuthLinkItem } from '@/components/ui/molecules/types/auth.types'
import { PasskeyStep } from '@/pages/auth/sign-in/PasskeyStep'
import { RecoveryStep } from '@/pages/auth/sign-in/RecoveryStep'
import { TotpStep } from '@/pages/auth/sign-in/TotpStep'
import type { SecondFactorStepProps } from '@/pages/auth/sign-in/types'
import { isPasskeySupported } from '@/services/auth/webauthn.service'
import type { SecondFactor } from '@/types/auth/login.types'

/** Écran du second facteur choisi, suivi des liens vers les autres facteurs du compte et du retour. */
export const SecondFactorStep = ({
  factor,
  factors,
  onSwitch,
  onBack,
  onSuccess,
  onExpired,
}: SecondFactorStepProps): ReactElement => {
  const { t } = useTranslation('auth')
  const labels: Record<SecondFactor, string> = {
    totp: t('signIn.second.useTotp'),
    passkey: t('signIn.second.usePasskey'),
    recovery: t('signIn.second.useRecovery'),
  }
  const others: SecondFactor[] = factors.filter(
    (other: SecondFactor): boolean =>
      other !== factor && (other !== 'passkey' || isPasskeySupported()),
  )
  const links: AuthLinkItem[] = [
    ...others.map((other: SecondFactor): AuthLinkItem => ({
      label: labels[other],
      onClick: (): void => onSwitch(other),
    })),
    { label: t('signIn.back'), onClick: onBack },
  ]

  return (
    <>
      {factor === 'totp' && (
        <TotpStep
          onSuccess={onSuccess}
          onExpired={onExpired}
        />
      )}
      {factor === 'passkey' && (
        <PasskeyStep
          onSuccess={onSuccess}
          onExpired={onExpired}
        />
      )}
      {factor === 'recovery' && (
        <RecoveryStep
          onSuccess={onSuccess}
          onExpired={onExpired}
        />
      )}
      <AuthLinks links={links} />
    </>
  )
}
