// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, Outlet } from 'react-router'

// -- Imports internes --
import { useSession } from '@/hooks/useSession'
import { ROUTES } from '@/router/constants'
import type { RequirePermissionProps } from '@/router/guards/types'

/**
 * Garde des pages d'administration : une personne qui ne détient pas la permission d'instance demandée est
 * renvoyée à l'accueil. Le serveur tranche aussi : la garde ne fait que lui épargner un écran vide.
 */
export const RequirePermission = ({ permission }: RequirePermissionProps): ReactElement => {
  const allowed: boolean = useSession().data?.instancePermissions.includes(permission) ?? false

  if (!allowed) {
    return (
      <Navigate
        to={ROUTES.home}
        replace
      />
    )
  }

  return <Outlet />
}
