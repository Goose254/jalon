// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, Outlet } from 'react-router'
import type { UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { PageLoader } from '@/components/ui/molecules/feedback/PageLoader'
import { isUnauthorized, useSession } from '@/hooks/useSession'
import { ROUTES } from '@/router/constants'
import { SessionFailure } from '@/router/guards/SessionFailure'
import type { AuthUser } from '@/types/auth/auth.types'

/** Garde des routes publiques : une personne déjà connectée est renvoyée à l'accueil. */
export const RedirectIfSignedIn = (): ReactElement => {
  const session: UseQueryResult<AuthUser, Error> = useSession()

  if (session.isPending) {
    return <PageLoader />
  }
  if (session.data) {
    return (
      <Navigate
        to={ROUTES.home}
        replace
      />
    )
  }
  if (session.isError && !isUnauthorized(session.error)) {
    return <SessionFailure onRetry={(): void => void session.refetch()} />
  }

  return <Outlet />
}
