// -- Imports internes --
import { apiClient } from '@/services/api/client'
import type { AuthUser } from '@/types/auth/auth.types'
import type { MeResponse } from '@/types/auth/session.types'

/** Clé de cache de la session. */
export const SESSION_QUERY_KEY: readonly string[] = ['auth', 'me']

const toAuthUser = (me: MeResponse): AuthUser => ({
  id: me.id,
  email: me.email,
  displayName: me.displayName,
  isInstanceAdmin: me.isInstanceAdmin,
  instancePermissions: me.instancePermissions,
  avatarColor: me.avatarColor ?? null,
  avatar: me.avatar,
  preferences: me.preferences ?? null,
})

/** Demande la session en cours ; un 401 est levé sans redirection : le garde de route décide. */
export const fetchSession = async (): Promise<AuthUser> => {
  const me: MeResponse = await apiClient.get<MeResponse>('/auth/me', {
    redirectOnAuthError: false,
  })

  return toAuthUser(me)
}

/** Ferme la session côté serveur. */
export const signOut = (): Promise<void> =>
  apiClient.post<void>('/auth/logout', undefined, { redirectOnAuthError: false })
