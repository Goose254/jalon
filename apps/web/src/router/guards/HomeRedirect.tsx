// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { Navigate } from 'react-router'

// -- Imports internes --
import { useSession } from '@/hooks/useSession'
import { takeConsentReturn } from '@/utils/consentReturn.utils'
import { lastProjectId, startPagePath } from '@/utils/startPage.utils'

/**
 * L'accueil d'une personne connectée : la page de départ qu'elle a choisie (la liste des projets par défaut), sauf
 * quand une connexion vient d'aboutir pour répondre à un assistant ; elle reprend alors l'écran de consentement qu'elle
 * avait laissé.
 */
export const HomeRedirect = (): ReactElement => {
  const startPage = useSession().data?.preferences?.startPage
  const [target] = useState<string>(
    (): string => takeConsentReturn() ?? startPagePath(startPage, lastProjectId()),
  )

  return (
    <Navigate
      to={target}
      replace
    />
  )
}
