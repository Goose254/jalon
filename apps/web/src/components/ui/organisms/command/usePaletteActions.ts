// -- Imports bibliothèques --
import { useQueryClient, type QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import {
  applyTransition,
  fetchIssue,
  fetchTransitions,
  updateIssue,
} from '@/services/issues/issues.service'
import { RELEASE_KEYS } from '@/services/releases/releaseKeys'
import type { Issue, Transition } from '@/types/issues/issues.types'

/** Ce que la palette fait sur le ticket ouvert, sans dépendre d'un écran de ticket monté. */
export type PaletteTicketActions = {
  assignToMe: (projectId: string, number: number, userId: string) => Promise<void>
  transitions: (projectId: string, number: number) => Promise<Transition[]>
  moveTo: (projectId: string, number: number, transitionId: string) => Promise<void>
}

/**
 * Actions de la palette sur un ticket. Chacune relit le ticket pour partir de sa version courante, puis fait relire les
 * listes et la fiche ouvertes. Un refus du serveur remonte à l'appelant, qui le laisse sans effet.
 */
export const usePaletteTicketActions = (): PaletteTicketActions => {
  const client: QueryClient = useQueryClient()
  const refresh = async (projectId: string, number: number): Promise<void> => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ISSUE_KEYS.project(projectId) }),
      client.invalidateQueries({ queryKey: ISSUE_KEYS.detail(projectId, number) }),
      client.invalidateQueries({ queryKey: RELEASE_KEYS.all(projectId) }),
    ])
  }
  const current = (projectId: string, number: number): Promise<Issue> =>
    client.query({
      queryKey: ISSUE_KEYS.detail(projectId, number),
      queryFn: (): Promise<Issue> => fetchIssue(projectId, number),
      staleTime: 0,
    })

  return {
    assignToMe: async (projectId: string, number: number, userId: string): Promise<void> => {
      const issue: Issue = await current(projectId, number)
      await updateIssue(projectId, number, { assigneeId: userId }, issue.version)
      await refresh(projectId, number)
    },
    transitions: (projectId: string, number: number): Promise<Transition[]> =>
      fetchTransitions(projectId, number),
    moveTo: async (projectId: string, number: number, transitionId: string): Promise<void> => {
      const issue: Issue = await current(projectId, number)
      await applyTransition(projectId, number, transitionId, issue.version)
      await refresh(projectId, number)
    },
  }
}
