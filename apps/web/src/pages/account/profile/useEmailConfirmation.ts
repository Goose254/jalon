// -- Imports bibliothèques --
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

// -- Imports internes --
import { useConfirmEmailChange } from '@/hooks/account/useProfileMutations'
import type { EmailConfirmationState } from '@/pages/account/profile/types'

/** Début du fragment que porte le lien du courriel : le jeton n'est jamais envoyé au serveur web ni gardé dans l'historique. */
const FRAGMENT_PREFIX: string = '#confirmer-courriel='

/**
 * Ouvre le lien de confirmation d'un changement d'adresse : le jeton est lu dans le fragment de l'adresse, retiré aussitôt
 * de la barre, et envoyé une seule fois au serveur, qui vérifie que la personne connectée est celle qui l'a demandé.
 */
export const useEmailConfirmation = (): EmailConfirmationState => {
  const { hash, pathname } = useLocation()
  const navigate = useNavigate()
  const confirm = useConfirmEmailChange()
  const [state, setState] = useState<EmailConfirmationState>(null)
  const sent = useRef<boolean>(false)

  useEffect((): void => {
    if (!hash.startsWith(FRAGMENT_PREFIX) || sent.current) {
      return
    }
    sent.current = true
    const token: string = hash.slice(FRAGMENT_PREFIX.length)
    void navigate(pathname, { replace: true })
    confirm.mutate(token, {
      onSuccess: (): void => setState('done'),
      onError: (): void => setState('failed'),
    })
  }, [hash, pathname, navigate, confirm])

  return state
}
