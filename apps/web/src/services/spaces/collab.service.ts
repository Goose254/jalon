// -- Imports internes --
import { parseCollabTicket } from '@/schemas/spaces/spaces.schemas'
import { apiClient } from '@/services/api/client'
import type { CollabTicketResponse } from '@/types/spaces/spaces.types'

/**
 * Billet de connexion à la co-édition d'une page : à usage unique, valable une minute. Une réponse 401 n'est pas
 * redirigée ici : la connexion en décide, avec son message.
 */
export const fetchCollabTicket = async (pageId: string): Promise<CollabTicketResponse> =>
  parseCollabTicket(
    await apiClient.post<unknown>(`/pages/${encodeURIComponent(pageId)}/collab-ticket`, undefined, {
      redirectOnAuthError: false,
    }),
  )
