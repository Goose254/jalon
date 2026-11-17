// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { searchDirectoryGroups, searchDirectoryUsers } from '@/services/directory/directory.service'
import { DIRECTORY_KEYS } from '@/services/directory/directoryKeys'
import type { DirectoryGroup, DirectoryUser } from '@/types/directory/directory.types'

/** Nombre minimal de lettres avant d'interroger l'annuaire. */
export const DIRECTORY_MIN_LENGTH: number = 2

/** Recherche de comptes ; sans assez de lettres, aucune requête (l'API refuse un texte vide). */
export const useDirectoryUsers = (q: string): UseQueryResult<DirectoryUser[], Error> =>
  useQuery<DirectoryUser[], Error>({
    queryKey: DIRECTORY_KEYS.users(q),
    queryFn: (): Promise<DirectoryUser[]> => searchDirectoryUsers(q),
    enabled: q.length >= DIRECTORY_MIN_LENGTH,
    staleTime: 30_000,
  })

/** Recherche de groupes ; mêmes règles que la recherche de comptes. */
export const useDirectoryGroups = (q: string): UseQueryResult<DirectoryGroup[], Error> =>
  useQuery<DirectoryGroup[], Error>({
    queryKey: DIRECTORY_KEYS.groups(q),
    queryFn: (): Promise<DirectoryGroup[]> => searchDirectoryGroups(q),
    enabled: q.length >= DIRECTORY_MIN_LENGTH,
    staleTime: 30_000,
  })
