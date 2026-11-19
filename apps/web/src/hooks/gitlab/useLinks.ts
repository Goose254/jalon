// -- Imports bibliothèques --
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'

// -- Imports internes --
import type { LinkMutations } from '@/hooks/gitlab/types'
import { GITLAB_KEYS } from '@/services/gitlab/gitlabKeys'
import {
  createLink,
  deleteLink,
  fetchConnectionChoices,
  fetchDeadEvents,
  fetchLinkHealth,
  fetchLinks,
  reconcileLink,
  registerWebhook,
  replayEvent,
  updateLink,
} from '@/services/gitlab/links.service'
import type {
  DeadEvent,
  GitlabConnectionChoice,
  GitlabHealthState,
  GitlabLink,
  NewLinkInput,
  ReconcileResult,
  UnlinkResult,
  UpdateLinkInput,
} from '@/types/gitlab/gitlab.types'

/** Délai pendant lequel un état de santé lu reste valable : chaque lecture appelle GitLab. */
const HEALTH_STALE_MS: number = 60_000

/** Dépôts liés au projet ; `enabled` faux quand la personne ne peut pas les lire. */
export const useLinksQuery = (
  projectId: string,
  enabled: boolean = true,
): UseQueryResult<GitlabLink[], Error> =>
  useQuery<GitlabLink[], Error>({
    queryKey: GITLAB_KEYS.links(projectId),
    queryFn: (): Promise<GitlabLink[]> => fetchLinks(projectId),
    enabled,
  })

/** Connexions que le projet peut choisir, lues à l'ouverture de la boîte de lien. */
export const useConnectionChoicesQuery = (
  projectId: string,
  enabled: boolean,
): UseQueryResult<GitlabConnectionChoice[], Error> =>
  useQuery<GitlabConnectionChoice[], Error>({
    queryKey: GITLAB_KEYS.choices(projectId),
    queryFn: (): Promise<GitlabConnectionChoice[]> => fetchConnectionChoices(projectId),
    enabled,
  })

/** État d'un lien, lu sur GitLab : une lecture par lien, sans nouvelle tentative. */
export const useLinkHealthQuery = (
  projectId: string,
  linkId: string,
): UseQueryResult<GitlabHealthState, Error> =>
  useQuery<GitlabHealthState, Error>({
    queryKey: GITLAB_KEYS.health(projectId, linkId),
    queryFn: (): Promise<GitlabHealthState> => fetchLinkHealth(projectId, linkId),
    staleTime: HEALTH_STALE_MS,
    retry: false,
  })

/** Événements abandonnés des dépôts du projet. */
export const useDeadEventsQuery = (
  projectId: string,
  enabled: boolean,
): UseQueryResult<DeadEvent[], Error> =>
  useQuery<DeadEvent[], Error>({
    queryKey: GITLAB_KEYS.deadEvents(projectId),
    queryFn: (): Promise<DeadEvent[]> => fetchDeadEvents(projectId),
    enabled,
  })

/** Remise d'un événement abandonné dans la file ; la liste se recharge après la réponse. */
export const useReplayEvent = (projectId: string): UseMutationResult<void, Error, string> => {
  const queryClient = useQueryClient()

  return useMutation<void, Error, string>({
    mutationFn: (eventId: string): Promise<void> => replayEvent(projectId, eventId),
    onSettled: (): Promise<void> =>
      queryClient.invalidateQueries({ queryKey: GITLAB_KEYS.deadEvents(projectId) }),
  })
}

/** Lien, réglage, retrait et réconciliation des dépôts : les listes se rechargent après la réponse. */
export const useLinkMutations = (projectId: string): LinkMutations => {
  const queryClient = useQueryClient()
  const settle = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: GITLAB_KEYS.project(projectId) })
  const settleLinks = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: GITLAB_KEYS.links(projectId) })

  return {
    create: useMutation({
      mutationFn: (input: NewLinkInput): Promise<GitlabLink> => createLink(projectId, input),
      onSettled: settle,
    }),
    update: useMutation({
      mutationFn: (input: UpdateLinkInput): Promise<GitlabLink> => updateLink(projectId, input),
      onSettled: settleLinks,
    }),
    remove: useMutation({
      mutationFn: (linkId: string): Promise<UnlinkResult> => deleteLink(projectId, linkId),
      onSettled: settle,
    }),
    register: useMutation({
      mutationFn: (linkId: string): Promise<GitlabLink> => registerWebhook(projectId, linkId),
      onSettled: settle,
    }),
    reconcile: useMutation({
      mutationFn: (linkId: string): Promise<ReconcileResult> => reconcileLink(projectId, linkId),
      onSettled: settleLinks,
    }),
  }
}
