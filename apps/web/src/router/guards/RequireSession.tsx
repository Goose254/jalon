// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, Outlet } from 'react-router'
import type { UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { isUnauthorized, useSession } from '@/hooks/useSession'
import { ROUTES } from '@/router/constants'
import { SessionFailure } from '@/router/guards/SessionFailure'
import type { AuthUser } from '@/types/auth/auth.types'

/** Garde des routes privées : chargeur pendant la demande, connexion sur un 401, sinon la page demandée. */
export const RequireSession = (): ReactElement => {
  const session: UseQueryResult<AuthUser, Error> = useSession()

  if (isUnauthorized(session.error)) {
    return (
      <Navigate
        to={ROUTES.signIn}
        replace
      />
    )
  }
  if (session.isPending) {
    return <LoadingState variant="screen" />
  }
  if (session.isError) {
    return <SessionFailure onRetry={(): void => void session.refetch()} />
  }

  return <Outlet />
}
