// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { ACCOUNT_KEYS } from '@/services/account/accountKeys'
import { fetchIdentity } from '@/services/account/identity.service'
import { fetchPasskeys } from '@/services/account/passkeys.service'
import { fetchProfile } from '@/services/account/profile.service'
import { fetchSecuritySummary } from '@/services/account/security.service'
import { fetchSessions } from '@/services/account/sessions.service'
import type { LinkedIdentity } from '@/types/account/identity.types'
import type { AccountPasskey } from '@/types/account/passkeys.types'
import type { AccountProfile } from '@/types/account/profile.types'
import type { SecuritySummary } from '@/types/account/security.types'
import type { AccountSession } from '@/types/account/sessions.types'

/** État de sécurité du compte : mode de connexion et facteurs en place. */
export const useSecurityQuery = (): UseQueryResult<SecuritySummary, Error> =>
  useQuery<SecuritySummary, Error>({
    queryKey: ACCOUNT_KEYS.security,
    queryFn: fetchSecuritySummary,
  })

/** Clés d'accès du compte ; sans clé à gérer (compte GitLab), aucune requête. */
export const usePasskeysQuery = (enabled: boolean): UseQueryResult<AccountPasskey[], Error> =>
  useQuery<AccountPasskey[], Error>({
    queryKey: ACCOUNT_KEYS.passkeys,
    queryFn: fetchPasskeys,
    enabled,
  })

/** Sessions ouvertes du compte. */
export const useSessionsQuery = (): UseQueryResult<AccountSession[], Error> =>
  useQuery<AccountSession[], Error>({
    queryKey: ACCOUNT_KEYS.sessions,
    queryFn: fetchSessions,
  })

/** Identité du fournisseur de connexion unique rattachée au compte, ou null ; sans connexion unique, aucune requête. */
export const useIdentityQuery = (enabled: boolean): UseQueryResult<LinkedIdentity | null, Error> =>
  useQuery<LinkedIdentity | null, Error>({
    queryKey: ACCOUNT_KEYS.identity,
    queryFn: fetchIdentity,
    enabled,
  })

/** Profil du compte : noms, adresse, couleur d'avatar et résumé des méthodes de connexion. */
export const useProfileQuery = (): UseQueryResult<AccountProfile, Error> =>
  useQuery<AccountProfile, Error>({
    queryKey: ACCOUNT_KEYS.profile,
    queryFn: fetchProfile,
  })
