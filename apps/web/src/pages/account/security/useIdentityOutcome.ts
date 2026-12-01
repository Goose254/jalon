// -- Imports bibliothèques --
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

// -- Imports internes --
import { parseIdentityOutcome } from '@/schemas/account/identity.schemas'
import type { IdentityOutcome } from '@/types/account/identity.types'

/** Résultat du retour du fournisseur lu dans l'adresse, puis retiré de l'adresse : un rechargement ne le rejoue pas. */
export const useIdentityOutcome = (): IdentityOutcome | null => {
  const [params, setParams] = useSearchParams()
  const [outcome] = useState<IdentityOutcome | null>((): IdentityOutcome | null =>
    parseIdentityOutcome(params.get('sso')),
  )
  const present: boolean = params.has('sso')

  useEffect((): void => {
    if (present) {
      setParams({}, { replace: true })
    }
  }, [present, setParams])

  return outcome
}
