// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { Navigate } from 'react-router'

// -- Imports internes --
import { useSession } from '@/hooks/useSession'
import { takeConsentReturn } from '@/utils/consentReturn.utils'
import { takeReturnTo } from '@/utils/returnTo.utils'
import { lastProjectId, startPagePath } from '@/utils/startPage.utils'

/**
 * L'accueil d'une personne connectée : la page de départ qu'elle a choisie (la liste des projets par défaut), sauf
 * quand une connexion vient d'aboutir pour répondre à un assistant, qui reprend l'écran de consentement laissé, ou
 * après une session terminée, qui reprend la page quittée. Toute connexion aboutit ici, mot de passe, second facteur ou
 * fournisseur d'identité : les deux reprises sont lues une seule fois.
 */
export const HomeRedirect = (): ReactElement => {
  const session = useSession().data
  const startPage = session?.preferences?.startPage
  const [target] = useState<string>((): string => {
    const consent: string | null = takeConsentReturn()
    const back: string | null = session === undefined ? null : takeReturnTo(session.id)

    return consent ?? back ?? startPagePath(startPage, lastProjectId())
  })

  return (
    <Navigate
      to={target}
      replace
    />
  )
}
