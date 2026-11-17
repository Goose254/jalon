// -- Imports internes --
import { parseDirectoryGroups, parseDirectoryUsers } from '@/schemas/directory/directory.schemas'
import { apiClient } from '@/services/api/client'
import type { DirectoryGroup, DirectoryUser } from '@/types/directory/directory.types'

/** Comptes actifs dont le nom ou l'adresse contient le texte (vingt au plus). */
export const searchDirectoryUsers = async (q: string): Promise<DirectoryUser[]> =>
  parseDirectoryUsers(await apiClient.get<unknown>('/directory/users', { params: { q } }))

/** Groupes dont le nom contient le texte (vingt au plus). */
export const searchDirectoryGroups = async (q: string): Promise<DirectoryGroup[]> =>
  parseDirectoryGroups(await apiClient.get<unknown>('/directory/groups', { params: { q } }))
