// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { IdentityCard } from '@/pages/account/security/IdentityCard'
import { PasskeysCard } from '@/pages/account/security/PasskeysCard'
import { PasswordCard } from '@/pages/account/security/PasswordCard'
import { RecoveryCard } from '@/pages/account/security/RecoveryCard'
import { SignInCard } from '@/pages/account/security/SignInCard'
import { TotpCard } from '@/pages/account/security/TotpCard'
import type { SecurityCardsProps } from '@/pages/account/security/types'

/**
 * Les cartes des identifiants, les mêmes quelle que soit la façon dont la session s'est ouverte : comment le compte peut
 * se connecter, mot de passe, application d'authentification, clés d'accès, codes de secours, connexion unique.
 */
export const SecurityCards = ({ summary, outcome }: SecurityCardsProps): ReactElement => {
  return (
    <>
      <SignInCard
        summary={summary}
        outcome={outcome}
      />
      <PasswordCard summary={summary} />
      <TotpCard summary={summary} />
      <PasskeysCard summary={summary} />
      <RecoveryCard summary={summary} />
      <IdentityCard outcome={outcome} />
    </>
  )
}
