// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { useSecurityQuery } from '@/hooks/account/useAccountQueries'
import classes from '@/pages/account/Account.module.css'
import { AssistantsCard } from '@/pages/account/security/AssistantsCard'
import { CardState } from '@/pages/account/security/CardState'
import { ExternalAccountCard } from '@/pages/account/security/ExternalAccountCard'
import { LocalCards } from '@/pages/account/security/LocalCards'
import { SessionsCard } from '@/pages/account/security/SessionsCard'

/**
 * Sécurité du compte : l'unique endroit des identifiants. Une carte par sujet, le mot de passe, la seconde vérification,
 * les codes de récupération et le fournisseur de connexion, puis les sessions et les assistants connectés. Un compte
 * GitLab ne garde que les sessions et les assistants, une carte explique le reste. Chaque carte charge ses données seule :
 * l'échec de l'une laisse les autres utilisables.
 */
export const AccountSecurityPage = (): ReactElement => {
  const security = useSecurityQuery()

  return (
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
      <SessionsCard />
      <AssistantsCard />
    </Box>
  )
}
