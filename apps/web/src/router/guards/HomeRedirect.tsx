// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { Navigate } from 'react-router'

// -- Imports internes --
import { ROUTES } from '@/router/constants'
import { takeConsentReturn } from '@/utils/consentReturn.utils'

/**
 * L'accueil d'une personne connectée : la liste des projets, sauf quand une connexion vient d'aboutir pour répondre à
 * un assistant ; elle reprend alors l'écran de consentement qu'elle avait laissé.
 */
export const HomeRedirect = (): ReactElement => {
  const [target] = useState<string>((): string => takeConsentReturn() ?? ROUTES.projects)

  return (
    <Navigate
      to={target}
      replace
    />
  )
}
