// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, Outlet } from 'react-router'

// -- Imports internes --
import { useSession } from '@/hooks/useSession'
import { ROUTES } from '@/router/constants'

/** Garde des routes d'administration : une personne qui n'administre pas l'instance est renvoyée à l'accueil. */
export const RequireAdmin = (): ReactElement => {
  const isAdmin: boolean = useSession().data?.isInstanceAdmin ?? false

  if (!isAdmin) {
    return (
      <Navigate
        to={ROUTES.home}
        replace
      />
    )
  }

  return <Outlet />
}
