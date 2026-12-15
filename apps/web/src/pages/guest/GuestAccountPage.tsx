// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { useSecurityQuery } from '@/hooks/account/useAccountQueries'
import { useGuestMe } from '@/hooks/guests/useGuestSpaceQueries'
import { useGuestTitle } from '@/hooks/guests/useGuestTitle'
import { CardState } from '@/pages/account/security/CardState'
import { PasswordCard } from '@/pages/account/security/PasswordCard'
import { RecoveryCard } from '@/pages/account/security/RecoveryCard'
import { SessionsCard } from '@/pages/account/security/SessionsCard'
import { TotpCard } from '@/pages/account/security/TotpCard'
import classes from '@/pages/guest/Guest.module.css'
import { GuestPreferencesCard } from '@/pages/guest/GuestPreferencesCard'

/**
 * Le compte de l'invité : préférences, mot de passe, application d'authentification, codes de secours et sessions.
 * Rien d'autre : ni avatar, ni adresse (un administrateur la change), ni clés d'accès, ni assistants.
 */
export const GuestAccountPage = (): ReactElement => {
  const { t } = useTranslation('guests')
  const me = useGuestMe()
  const security = useSecurityQuery()
  useGuestTitle(t('space.account.title'))

  return (
    <Box className={classes['stack']}>
      <PageHeader
        title={t('space.account.title')}
        subtitle={t('space.account.subtitle')}
      />
      {me.data !== undefined && <GuestPreferencesCard me={me.data} />}
      {security.isPending || security.isError ? (
        <Card>
          <CardState
            failed={security.isError}
            onRetry={(): void => void security.refetch()}
          />
        </Card>
      ) : (
        <>
          <PasswordCard summary={security.data} />
          <TotpCard
            summary={security.data}
            removable={false}
          />
          <RecoveryCard summary={security.data} />
        </>
      )}
      <SessionsCard withAssistants={false} />
    </Box>
  )
}
