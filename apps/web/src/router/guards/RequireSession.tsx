// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, Outlet, useLocation, type Location } from 'react-router'
import type { UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { isUnauthorized, useSession } from '@/hooks/useSession'
import { ROUTES } from '@/router/constants'
import { SessionFailure } from '@/router/guards/SessionFailure'
import { reasonOf } from '@/services/api/error.utils'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState, AuthUser } from '@/types/auth/auth.types'
import { rememberReturnTo } from '@/utils/returnTo.utils'

/**
 * Garde des routes privées : chargeur pendant la demande, connexion sur un 401, sinon la page demandée. Sur un 401, la
 * page demandée est retenue : la connexion y ramène. Une session d'invité n'a rien à faire ici : elle rejoint son espace.
 */
export const RequireSession = (): ReactElement => {
  const session: UseQueryResult<AuthUser, Error> = useSession()
  const location: Location = useLocation()
  const userId: string | undefined = useAuthStore(
    (state: AuthState): string | undefined => state.user?.id,
  )

  if (isUnauthorized(session.error)) {
    rememberReturnTo(location, userId)

    return (
      <Navigate
        to={ROUTES.signIn}
        replace
      />
    )
  }
  if (reasonOf(session.error) === 'guest_only') {
    return (
      <Navigate
        to={ROUTES.guestHome}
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
