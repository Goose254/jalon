// -- Imports internes --
import {
  parseDeliveries,
  parseDestination,
  parseDestinations,
  parseRemovedDestination,
  parseWebhook,
  parseWebhooks,
  parseWebhookWithSecret,
} from '@/schemas/integrations/integrations.schemas'
import { apiClient } from '@/services/api/client'
import type {
  NewWebhookInput,
  RemovedDestination,
  ReplayDeliveryInput,
  UpdateWebhookInput,
  Webhook,
  WebhookDelivery,
  WebhookDestination,
  WebhookWithSecret,
} from '@/types/integrations/webhooks.types'

const DESTINATIONS: string = '/admin/integrations/webhook-destinations'

const webhooksPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/webhooks`

const webhookPath = (projectId: string, id: string): string =>
  `${webhooksPath(projectId)}/${encodeURIComponent(id)}`

/** Hôtes autorisés comme destinations des webhooks. */
export const fetchDestinations = async (): Promise<WebhookDestination[]> =>
  parseDestinations(await apiClient.get<unknown>(DESTINATIONS))

/** Ajoute un hôte à la liste des destinations autorisées. */
export const addDestination = async (host: string): Promise<WebhookDestination> =>
  parseDestination(await apiClient.post<unknown>(DESTINATIONS, { host }))

/** Retire une destination ; les webhooks qui la visaient sont désactivés. */
export const removeDestination = async (id: string): Promise<RemovedDestination> =>
  parseRemovedDestination(
    await apiClient.delete<unknown>(`${DESTINATIONS}/${encodeURIComponent(id)}`),
  )

/** Webhooks d'un projet. */
export const fetchWebhooks = async (projectId: string): Promise<Webhook[]> =>
  parseWebhooks(await apiClient.get<unknown>(webhooksPath(projectId)))

/** Crée un webhook : la réponse porte son secret de signature, servi cette seule fois. */
export const createWebhook = async (
  projectId: string,
  input: NewWebhookInput,
): Promise<WebhookWithSecret> =>
  parseWebhookWithSecret(await apiClient.post<unknown>(webhooksPath(projectId), input))

/** Modifie un webhook ; l'activer efface le motif de sa désactivation. */
export const updateWebhook = async (
  projectId: string,
  { id, change }: UpdateWebhookInput,
): Promise<Webhook> =>
  parseWebhook(await apiClient.patch<unknown>(webhookPath(projectId, id), change))

/** Supprime un webhook. */
export const deleteWebhook = async (projectId: string, id: string): Promise<void> => {
  await apiClient.delete<void>(webhookPath(projectId, id))
}

/** Change le secret de signature : le nouveau est servi cette seule fois. */
export const rotateWebhookSecret = async (
  projectId: string,
  id: string,
): Promise<WebhookWithSecret> =>
  parseWebhookWithSecret(
    await apiClient.post<unknown>(`${webhookPath(projectId, id)}/rotate-secret`),
  )

/** Met une livraison d'essai en file. */
export const sendTestDelivery = async (projectId: string, id: string): Promise<void> => {
  await apiClient.post<unknown>(`${webhookPath(projectId, id)}/test`)
}

/** Dernières livraisons d'un webhook. */
export const fetchDeliveries = async (
  projectId: string,
  webhookId: string,
): Promise<WebhookDelivery[]> =>
  parseDeliveries(await apiClient.get<unknown>(`${webhookPath(projectId, webhookId)}/deliveries`))

/** Remet en file une livraison abandonnée. */
export const replayDelivery = async (
  projectId: string,
  { webhookId, deliveryId }: ReplayDeliveryInput,
): Promise<void> => {
  await apiClient.post<unknown>(
    `${webhookPath(projectId, webhookId)}/deliveries/${encodeURIComponent(deliveryId)}/replay`,
  )
}
