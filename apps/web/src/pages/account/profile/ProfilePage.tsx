// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { useProfileQuery } from '@/hooks/account/useAccountQueries'
import classes from '@/pages/account/Account.module.css'
import { AvatarCard } from '@/pages/account/profile/AvatarCard'
import { EmailCard } from '@/pages/account/profile/EmailCard'
import { NamesCard } from '@/pages/account/profile/NamesCard'
import { SummaryCard } from '@/pages/account/profile/SummaryCard'
import { useEmailConfirmation } from '@/pages/account/profile/useEmailConfirmation'
import { CardState } from '@/pages/account/security/CardState'

/**
 * Profil : identité (prénom, nom, nom affiché, intitulé), avatar, adresse e-mail et un résumé des méthodes de connexion.
 * La page ouvre aussi le lien de confirmation d'un changement d'adresse que la personne a reçu par courriel.
 */
export const ProfilePage = (): ReactElement => {
  const profile = useProfileQuery()
  const confirmation = useEmailConfirmation()

  if (profile.isPending || profile.isError) {
    return (
      <Box className={classes['stack']}>
        <Card>
          <CardState
            failed={profile.isError}
            onRetry={(): void => void profile.refetch()}
          />
        </Card>
      </Box>
    )
  }

  return (
    <Box className={classes['stack']}>
      <NamesCard profile={profile.data} />
      <AvatarCard profile={profile.data} />
      <EmailCard
        profile={profile.data}
        confirmation={confirmation}
      />
      <SummaryCard profile={profile.data} />
    </Box>
  )
}
