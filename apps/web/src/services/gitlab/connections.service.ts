// -- Imports internes --
import { parseConnection, parseConnections } from '@/schemas/gitlab/gitlab.schemas'
import { apiClient } from '@/services/api/client'
import type {
  GitlabConnection,
  NewConnectionInput,
  UpdateConnectionInput,
} from '@/types/gitlab/gitlab.types'

const BASE: string = '/admin/integrations/gitlab/connections'

/** Connexions GitLab de l'instance. */
export const fetchConnections = async (): Promise<GitlabConnection[]> =>
  parseConnections(await apiClient.get<unknown>(BASE))

/** Crée une connexion : le serveur appelle GitLab pour la vérifier. */
export const createConnection = async (input: NewConnectionInput): Promise<GitlabConnection> =>
  parseConnection(await apiClient.post<unknown>(BASE, input))

/** Modifie une connexion ; sans jeton dans le changement, le jeton en place est gardé. */
export const updateConnection = async ({
  id,
  change,
}: UpdateConnectionInput): Promise<GitlabConnection> =>
  parseConnection(await apiClient.patch<unknown>(`${BASE}/${encodeURIComponent(id)}`, change))

/** Supprime une connexion que plus aucun projet n'utilise. */
export const deleteConnection = async (id: string): Promise<void> => {
  await apiClient.delete<void>(`${BASE}/${encodeURIComponent(id)}`)
}
