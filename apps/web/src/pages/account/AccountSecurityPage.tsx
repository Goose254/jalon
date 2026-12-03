// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { useSecurityQuery } from '@/hooks/account/useAccountQueries'
import classes from '@/pages/account/Account.module.css'
import { AssistantsCard } from '@/pages/account/security/AssistantsCard'
import { CardState } from '@/pages/account/security/CardState'
import { SecurityCards } from '@/pages/account/security/SecurityCards'
import { SessionsCard } from '@/pages/account/security/SessionsCard'
import { useIdentityOutcome } from '@/pages/account/security/useIdentityOutcome'

/**
 * Sécurité du compte : l'unique endroit des identifiants, le même quelle que soit la façon dont la session s'est
 * ouverte, par mot de passe ou par le fournisseur de connexion unique. Une carte par sujet, puis les sessions et les
 * assistants connectés. Chaque carte charge ses données seule : l'échec de l'une laisse les autres utilisables.
 */
export const AccountSecurityPage = (): ReactElement => {
  const security = useSecurityQuery()
  const outcome = useIdentityOutcome()

  return (
    <Box className={classes['stack']}>
      {security.isPending || security.isError ? (
        <Card>
          <CardState
            failed={security.isError}
            onRetry={(): void => void security.refetch()}
          />
        </Card>
      ) : (
        <SecurityCards
          summary={security.data}
          outcome={outcome}
        />
      )}
      <SessionsCard />
      <AssistantsCard />
    </Box>
  )
}
