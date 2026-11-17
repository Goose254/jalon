// -- Imports internes --
import { parseAdminProjects, parseBinding } from '@/schemas/admin/authz.schemas'
import { apiClient } from '@/services/api/client'
import type { AccessBinding, AdminProject } from '@/types/admin/authz.types'

/** Projets de l'instance : clé, nom, responsable et effectif, jamais le contenu. */
export const fetchAdminProjects = async (): Promise<AdminProject[]> =>
  parseAdminProjects(await apiClient.get<unknown>('/admin/projects'))

/** L'appelant s'accorde un rôle de projet ; l'accord est journalisé et visible des administrateurs du projet. */
export const selfGrantProjectRole = async (
  projectId: string,
  role: string,
): Promise<AccessBinding> =>
  parseBinding(
    await apiClient.post<unknown>(`/admin/projects/${encodeURIComponent(projectId)}/self-grant`, {
      role,
    }),
  )
