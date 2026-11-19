// -- Imports internes --
import {
  parseConnectionChoices,
  parseDeadEvents,
  parseHealth,
  parseLink,
  parseLinks,
  parseReconcile,
  parseUnlink,
} from '@/schemas/gitlab/gitlab.schemas'
import { apiClient } from '@/services/api/client'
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

const base = (projectId: string): string => `/projects/${encodeURIComponent(projectId)}/gitlab`

const linkPath = (projectId: string, linkId: string): string =>
  `${base(projectId)}/links/${encodeURIComponent(linkId)}`

/** Connexions de l'instance parmi lesquelles un projet choisit. */
export const fetchConnectionChoices = async (
  projectId: string,
): Promise<GitlabConnectionChoice[]> =>
  parseConnectionChoices(await apiClient.get<unknown>(`${base(projectId)}/connections`))

/** Dépôts liés au projet. */
export const fetchLinks = async (projectId: string): Promise<GitlabLink[]> =>
  parseLinks(await apiClient.get<unknown>(`${base(projectId)}/links`))

/** Lie un dépôt : le serveur y enregistre le webhook. */
export const createLink = async (projectId: string, input: NewLinkInput): Promise<GitlabLink> =>
  parseLink(await apiClient.post<unknown>(`${base(projectId)}/links`, input))

/** Enregistre le webhook d'un dépôt lié sans webhook. */
export const registerWebhook = async (projectId: string, linkId: string): Promise<GitlabLink> =>
  parseLink(await apiClient.post<unknown>(`${linkPath(projectId, linkId)}/register-webhook`))

/** Active, désactive ou règle la synchronisation des releases d'un lien. */
export const updateLink = async (
  projectId: string,
  { id, change }: UpdateLinkInput,
): Promise<GitlabLink> => parseLink(await apiClient.patch<unknown>(linkPath(projectId, id), change))

/** Retire un lien ; `hookRemoved` dit si le webhook a quitté GitLab. */
export const deleteLink = async (projectId: string, linkId: string): Promise<UnlinkResult> =>
  parseUnlink(await apiClient.delete<unknown>(linkPath(projectId, linkId)))

/** État du webhook et du dépôt d'un lien. */
export const fetchLinkHealth = async (
  projectId: string,
  linkId: string,
): Promise<GitlabHealthState> =>
  parseHealth(await apiClient.get<unknown>(`${linkPath(projectId, linkId)}/health`))

/** Relit les demandes de fusion et les étiquettes qui ont changé sur GitLab. */
export const reconcileLink = async (projectId: string, linkId: string): Promise<ReconcileResult> =>
  parseReconcile(await apiClient.post<unknown>(`${linkPath(projectId, linkId)}/reconcile`))

/** Événements abandonnés des dépôts du projet. */
export const fetchDeadEvents = async (projectId: string): Promise<DeadEvent[]> =>
  parseDeadEvents(await apiClient.get<unknown>(`${base(projectId)}/events/dead`))

/** Remet un événement abandonné dans la file. */
export const replayEvent = async (projectId: string, eventId: string): Promise<void> => {
  await apiClient.post<unknown>(`${base(projectId)}/events/${encodeURIComponent(eventId)}/replay`)
}
