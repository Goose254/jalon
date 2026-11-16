// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Stack } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { ChoiceCard } from '@/components/ui/molecules/security/ChoiceCard'
import { FACTOR_GROUP } from '@/pages/auth/invitation/constants'
import type { FactorStepProps } from '@/pages/auth/invitation/types'
import { isPasskeySupported } from '@/services/auth/webauthn.service'
import type { EnrollmentFactor } from '@/types/auth/enrollment.types'

/** Choix du second facteur : application d'authentification, ou clé d'accès quand le navigateur la gère. */
export const FactorStep = ({ onChoose }: FactorStepProps): ReactElement => {
  const { t } = useTranslation('auth')
  const [factor, setFactor] = useState<EnrollmentFactor>('totp')

  return (
    <Stack gap="1.25rem">
      <Stack
        gap="1.25rem"
        role="radiogroup"
        aria-label={t('invitation.factor.group')}
      >
        <ChoiceCard
          autoFocus
          name={FACTOR_GROUP}
          value="totp"
          checked={factor === 'totp'}
          onChange={(): void => setFactor('totp')}
          icon="phone"
          title={t('invitation.factor.totp.title')}
          description={t('invitation.factor.totp.description')}
        />
        {isPasskeySupported() && (
          <ChoiceCard
            name={FACTOR_GROUP}
            value="passkey"
            checked={factor === 'passkey'}
            onChange={(): void => setFactor('passkey')}
            icon="key"
            title={t('invitation.factor.passkey.title')}
            description={t('invitation.factor.passkey.description')}
          />
        )}
      </Stack>
      <PrimaryButton
        fullWidth
        onClick={(): void => onChoose(factor)}
      >
        {t('invitation.factor.submit')}
      </PrimaryButton>
    </Stack>
  )
}
