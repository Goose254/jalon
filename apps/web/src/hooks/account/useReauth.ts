// -- Imports bibliothèques --
import { useEffect, useState } from 'react'

// -- Imports internes --
import { useSecurityQuery } from '@/hooks/account/useAccountQueries'
import type { ReauthProof, SecuritySummary } from '@/types/account/security.types'

/** Ce que la page sait de la façon de prouver sa présence avant un changement sensible */
export type Reauth = {
  /** L'authentification récente de la session est valable : aucune saisie n'est nécessaire */
  recent: boolean
  /** Fin de validité de l'authentification récente, ou null */
  until: Date | null
  /** Le compte a un mot de passe : il peut le saisir */
  passwordSet: boolean
  /** Le compte peut se ré-authentifier auprès du fournisseur de connexion unique */
  provider: boolean
  /** Vrai quand la saisie (éventuellement vide) suffit à envoyer la demande */
  canSubmit: (password: string) => boolean
  /** La preuve à joindre à la demande : le mot de passe saisi, sinon l'authentification récente */
  proof: (password: string) => ReauthProof
}

/**
 * Comment prouver sa présence : l'authentification récente de la session si elle est valable (rien à saisir), sinon le
 * mot de passe actuel quand le compte en a un, sinon un passage chez le fournisseur de connexion unique.
 */
export const useReauth = (): Reauth => {
  const summary: SecuritySummary | undefined = useSecurityQuery().data
  const until: Date | null =
    summary?.recentAuthUntil != null ? new Date(summary.recentAuthUntil) : null
  const untilTime: number | null = until === null ? null : until.getTime()
  const [now, setNow] = useState<number>((): number => Date.now())
  const recent: boolean = untilTime !== null && untilTime > now

  // L'authentification récente s'éteint d'elle-même : la page cesse de la proposer à l'échéance.
  useEffect((): (() => void) | void => {
    if (untilTime === null) {
      return
    }
    const timer: ReturnType<typeof setTimeout> = setTimeout(
      (): void => setNow(Date.now()),
      Math.max(0, untilTime - Date.now()) + 50,
    )

    return (): void => clearTimeout(timer)
  }, [untilTime])
  const passwordSet: boolean = summary?.passwordSet === true

  return {
    recent,
    until: recent ? until : null,
    passwordSet,
    provider: summary?.signInMethods?.provider === true,
    canSubmit: (password: string): boolean => recent || (passwordSet && password !== ''),
    proof: (password: string): ReauthProof =>
      password !== '' ? { currentPassword: password } : { recentAuth: true },
  }
}
