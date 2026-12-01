// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useSearchParams } from 'react-router'

// -- Imports internes --
import { SignInFlow } from '@/pages/auth/sign-in/SignInFlow'
import { SsoNoticePage } from '@/pages/auth/sign-in/SsoNoticePage'
import type { SsoOutcome } from '@/pages/auth/sign-in/types'

/** Valeurs du paramètre `sso` posé par le retour de GitLab, et le résultat que chacune désigne. */
const OUTCOMES: ReadonlyMap<string, SsoOutcome> = new Map<string, SsoOutcome>([
  ['demande', 'request'],
  ['refuse', 'refused'],
  ['indisponible', 'unavailable'],
  ['adresse', 'unverified'],
  ['demande-refusee', 'requestRefused'],
  ['desactive', 'deactivated'],
])

/** Lit le paramètre `sso` ; toute autre valeur est ignorée. */
const readOutcome = (value: string | null): SsoOutcome | null =>
  value === null ? null : (OUTCOMES.get(value) ?? null)

/** Page de connexion : le parcours par mot de passe, ou la page neutre du retour de GitLab. */
export const SignInPage = (): ReactElement => {
  const [searchParams, setSearchParams] = useSearchParams()
  const outcome: SsoOutcome | null = readOutcome(searchParams.get('sso'))

  if (outcome !== null) {
    return (
      <SsoNoticePage
        outcome={outcome}
        onBack={(): void => setSearchParams({}, { replace: true })}
      />
    )
  }

  return <SignInFlow />
}
