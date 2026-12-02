// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { useSecurityQuery } from '@/hooks/account/useAccountQueries'
import { NotificationsCard } from '@/pages/account/notifications/NotificationsCard'
import { AssistantsCard } from '@/pages/account/security/AssistantsCard'
import { CardState } from '@/pages/account/security/CardState'
import { ExternalAccountCard } from '@/pages/account/security/ExternalAccountCard'
import { LocalCards } from '@/pages/account/security/LocalCards'
import classes from '@/pages/account/security/Security.module.css'
import { SessionsCard } from '@/pages/account/security/SessionsCard'

/**
 * Compte : une carte par sujet, la sécurité puis les notifications, les sessions et les assistants connectés. Un compte GitLab ne garde que les sessions, une carte
 * explique le reste. Chaque carte charge ses données seule : l'échec de l'une laisse les autres utilisables.
 */
export const AccountSecurityPage = (): ReactElement => {
  const { t } = useTranslation('account')
  const security = useSecurityQuery()

  return (
    <>
      <PageHeader
        title={t('page.title')}
        subtitle={t('page.subtitle')}
      />
      <Box className={classes['stack']}>
        {security.isPending || security.isError ? (
          <Card>
            <CardState
              failed={security.isError}
              onRetry={(): void => void security.refetch()}
            />
          </Card>
        ) : security.data.signInMethod === 'gitlab' ? (
          <ExternalAccountCard />
        ) : (
          <LocalCards summary={security.data} />
        )}
        <NotificationsCard />
        <SessionsCard />
        <AssistantsCard />
      </Box>
    </>
  )
}
