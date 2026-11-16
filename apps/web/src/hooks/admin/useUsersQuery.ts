// -- Imports bibliothèques --
import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { ADMIN_KEYS } from '@/services/admin/adminKeys'
import { fetchUserDetail, fetchUsers } from '@/services/admin/users.service'
import type { UserDetail, UserFilters, UsersResponse } from '@/types/admin/users.types'

/** Liste des comptes ; la liste précédente reste affichée pendant qu'un filtre se recharge. */
export const useUsersQuery = (filters: UserFilters): UseQueryResult<UsersResponse, Error> =>
  useQuery<UsersResponse, Error>({
    queryKey: ADMIN_KEYS.users(filters),
    queryFn: (): Promise<UsersResponse> => fetchUsers(filters),
    placeholderData: keepPreviousData,
  })

/** Détail d'un compte ; sans identifiant, aucune requête. */
export const useUserDetailQuery = (id: string | null): UseQueryResult<UserDetail, Error> =>
  useQuery<UserDetail, Error>({
    queryKey: ADMIN_KEYS.user(id ?? ''),
    queryFn: (): Promise<UserDetail> => fetchUserDetail(id ?? ''),
    enabled: id !== null,
  })
