// -- Imports bibliothèques --
import type { QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import { PLANNING_KEYS } from '@/services/planning/planningKeys'

/**
 * Recharge tout ce qu'un déplacement, un classement ou un changement de sprint touche : le tableau, le backlog,
 * les sprints et leurs rapports, puis les tickets du projet et ceux des listes sur tous les projets.
 */
export const invalidatePlanning = async (client: QueryClient, projectId: string): Promise<void> => {
  await Promise.all([
    client.invalidateQueries({ queryKey: PLANNING_KEYS.project(projectId) }),
    client.invalidateQueries({ queryKey: ISSUE_KEYS.project(projectId) }),
    client.invalidateQueries({ queryKey: ISSUE_KEYS.cross }),
  ])
}
