// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardRow } from '@/components/ui/molecules/cards/CardRow'
import classes from '@/pages/account/profile/Profile.module.css'
import type { ProfileCardProps } from '@/pages/account/profile/types'
import { ROUTES } from '@/router/constants'
import { formatLongDate } from '@/utils/date.utils'

/** Résumé en lecture seule : les méthodes de connexion en place, chacune avec un lien vers la page Sécurité, l'ancienneté et les rôles. */
export const SummaryCard = ({ profile }: ProfileCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const { password, authenticator, passkeys, provider } = profile.signIn
  const rows: { key: string; label: string; value: string }[] = [
    {
      key: 'password',
      label: t('profile.summary.password'),
      value: password ? t('profile.summary.passwordOn') : t('profile.summary.passwordOff'),
    },
    {
      key: 'authenticator',
      label: t('profile.summary.authenticator'),
      value: authenticator
        ? t('profile.summary.authenticatorOn')
        : t('profile.summary.authenticatorOff'),
    },
    {
      key: 'passkeys',
      label: t('profile.summary.passkeys'),
      value:
        passkeys === 0
          ? t('profile.summary.passkeysNone')
          : t('profile.summary.passkeysCount', { count: passkeys }),
    },
    {
      key: 'provider',
      label: t('profile.summary.provider'),
      value: provider.linked
        ? t('profile.summary.providerOn', { username: provider.username ?? '' })
        : t('profile.summary.providerOff'),
    },
  ]

  return (
    <Card
      title={t('profile.summary.title')}
      description={t('profile.summary.description')}
    >
      <Box
        component="ul"
        className={classes['summaryList']}
      >
        {rows.map((row: { key: string; label: string; value: string }): ReactElement => (
          <li key={row.key}>
            <CardRow
              label={row.label}
              sublabel={row.value}
              action={
                <Link
                  to={ROUTES.accountSecurity}
                  aria-label={`${t('profile.summary.manage')} : ${row.label}`}
                >
                  {t('profile.summary.manage')}
                </Link>
              }
            />
          </li>
        ))}
      </Box>
      <Box
        component="p"
        className={classes['facts']}
      >
        <span>
          {t('profile.summary.memberSince', { date: formatLongDate(profile.memberSince) })}
        </span>
        <span>
          {profile.instanceRoles.length === 0
            ? t('profile.summary.noRoles')
            : t('profile.summary.roles', { roles: profile.instanceRoles.join(', ') })}
        </span>
      </Box>
    </Card>
  )
}
