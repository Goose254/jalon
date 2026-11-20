// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Stack, Text } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { AuthDivider } from '@/components/ui/molecules/auth/AuthDivider'
import { useSsoLabel } from '@/pages/auth/hooks/useSsoLabel'
import type { MethodStepProps } from '@/pages/auth/invitation/types'
import { startOidcSignIn } from '@/services/auth/login.service'

/** Choix de la méthode de connexion : GitLab en un clic, ou un mot de passe. */
export const MethodStep = ({ token, onPassword }: MethodStepProps): ReactElement => {
  const { t } = useTranslation('auth')
  const ssoLabel: string = useSsoLabel()

  return (
    <Stack gap="1.25rem">
      <PrimaryButton
        autoFocus
        fullWidth
        leftSection={<Icon name="gitlab" />}
        onClick={(): void => startOidcSignIn(token)}
      >
        {t('signIn.ssoButton', { label: ssoLabel })}
      </PrimaryButton>
      <AuthDivider compact>{t('invitation.method.or')}</AuthDivider>
      <DefaultButton
        fullWidth
        leftSection={<Icon name="lock" />}
        onClick={onPassword}
      >
        {t('invitation.method.password')}
      </DefaultButton>
      <Text
        size="sm"
        c="dimmed"
      >
        {t('invitation.method.hint')}
      </Text>
    </Stack>
  )
}
