// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { PasskeysCard } from '@/pages/account/security/PasskeysCard'
import { PasswordCard } from '@/pages/account/security/PasswordCard'
import { RecoveryCard } from '@/pages/account/security/RecoveryCard'
import { TotpCard } from '@/pages/account/security/TotpCard'
import type { SummaryCardProps } from '@/pages/account/security/types'

/** Cartes d'un compte à mot de passe : mot de passe, application d'authentification, clés d'accès, codes. */
export const LocalCards = ({ summary }: SummaryCardProps): ReactElement => {
  return (
    <>
      <PasswordCard />
      <TotpCard summary={summary} />
      <PasskeysCard summary={summary} />
      <RecoveryCard summary={summary} />
    </>
  )
}
