// -- Imports bibliothèques --
import { useEffect, type ReactElement } from 'react'
import { Navigate, Outlet, useNavigate, type NavigateFunction } from 'react-router'
import type { GuestMeView, Language } from '@jalon/shared'
import { useQueryClient, type QueryClient, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { GuestShell } from '@/components/ui/organisms/layouts/GuestShell'
import { useGuestMe } from '@/hooks/guests/useGuestSpaceQueries'
import { applyLanguage } from '@/i18n'
import { rememberLanguage } from '@/i18n/language'
import { ROUTES } from '@/router/constants'
import { SessionFailure } from '@/router/guards/SessionFailure'
import { statusOf } from '@/services/api/error.utils'
import { signOut } from '@/services/auth/session.service'

/**
 * Garde et coque de l'espace invité : sans session, la connexion ; une session de membre retourne à l'accueil des
 * membres ; sinon l'écran demandé, dans la langue de l'invité. Seules les routes de l'invité sont appelées ici.
 */
export const RequireGuest = (): ReactElement => {
  const me: UseQueryResult<GuestMeView, Error> = useGuestMe()
  const navigate: NavigateFunction = useNavigate()
  const queryClient: QueryClient = useQueryClient()
  const language: Language | undefined = me.data?.language

  useEffect((): void => {
    if (language !== undefined) {
      rememberLanguage(language)
      void applyLanguage(language)
    }
  }, [language])

  const leave = async (): Promise<void> => {
    try {
      await signOut()
    } catch {
      // La session locale n'a plus de valeur : la connexion décidera.
    }
    queryClient.clear()
    await navigate(ROUTES.signIn, { replace: true })
  }

  const status: number | undefined = statusOf(me.error)
  if (status === 401) {
    return (
      <Navigate
        to={ROUTES.signIn}
        replace
      />
    )
  }
  if (status === 403) {
    return (
      <Navigate
        to={ROUTES.home}
        replace
      />
    )
  }
  if (me.isPending) {
    return <LoadingState variant="screen" />
  }
  if (me.isError) {
    return <SessionFailure onRetry={(): void => void me.refetch()} />
  }

  return (
    <GuestShell
      name={me.data.displayName}
      onSignOut={(): void => void leave()}
    >
      <Outlet />
    </GuestShell>
  )
}
