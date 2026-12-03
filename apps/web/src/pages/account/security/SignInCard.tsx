// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { CardRow } from '@/components/ui/molecules/cards/CardRow'
import { useReauth } from '@/hooks/account/useReauth'
import { ReauthProviderButton } from '@/pages/account/security/ReauthProviderButton'
import classes from '@/pages/account/security/Security.module.css'
import type { SignInCardProps } from '@/pages/account/security/types'
import { useAuthMethods } from '@/pages/auth/hooks/useAuthMethods'
import type { IdentityOutcome } from '@/types/account/identity.types'
import { formatDateTime } from '@/utils/date.utils'

/**
 * Comment le compte peut se connecter, dit en toutes lettres : avec le fournisseur de connexion unique, avec le mot de
 * passe et un second facteur, ou les deux. Précise que le second facteur de Jalon protège la connexion par mot de passe,
 * et que la connexion par le fournisseur s'appuie sur la protection du fournisseur. Montre aussi si l'identité vient d'être
 * confirmée, et offre de la confirmer auprès du fournisseur.
 */
export const SignInCard = ({ summary, outcome }: SignInCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const methods = useAuthMethods()
  const reauth = useReauth()
  const label: string = methods.data?.ssoLabel ?? ''
  const shown: IdentityOutcome | null =
    outcome === 'reauthenticated' || outcome === 'reauthFailed' ? outcome : null
  const provider: boolean = summary.signInMethods?.provider === true
  const password: boolean = summary.signInMethods?.password ?? summary.passwordSet

  return (
    <Card
      title={t('signIn.title')}
      description={t('signIn.description')}
    >
      {shown !== null && (
        <Box className={classes['notice']}>
          <InlineAlert tone={shown === 'reauthenticated' ? 'ok' : 'danger'}>
            {t(`identity.outcome.${shown}`, { label })}
          </InlineAlert>
        </Box>
      )}
      {provider && (
        <CardRow
          icon="gitlab"
          label={t('signIn.provider', { label })}
          sublabel={t('signIn.providerHint', { label })}
          action={<StatusBadge tone="ok">{t('signIn.on')}</StatusBadge>}
        />
      )}
      <CardRow
        icon="key"
        label={password ? t('signIn.password') : t('signIn.noPassword')}
        sublabel={password ? t('signIn.passwordHint') : t('signIn.noPasswordHint')}
        action={
          <StatusBadge tone={password ? 'ok' : 'neutral'}>
            {password ? t('signIn.on') : t('signIn.off')}
          </StatusBadge>
        }
      />
      <CardBody>
        <p className={classes['note']}>
          {provider ? t('signIn.secondFactorRule', { label }) : t('signIn.secondFactorRuleLocal')}
        </p>
        {reauth.recent && reauth.until !== null ? (
          <InlineAlert tone="ok">
            {t('reauth.recentUntil', { time: formatDateTime(reauth.until.toISOString()) })}
          </InlineAlert>
        ) : (
          provider && (
            <Box className={classes['alternative']}>
              <p className={classes['note']}>{t('reauth.explain', { label })}</p>
              <ReauthProviderButton />
            </Box>
          )
        )}
      </CardBody>
    </Card>
  )
}
