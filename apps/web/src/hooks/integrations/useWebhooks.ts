// -- Imports bibliothèques --
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { DestinationMutations, WebhookMutations } from '@/hooks/integrations/types'
import { INTEGRATION_KEYS } from '@/services/integrations/integrationKeys'
import {
  addDestination,
  createWebhook,
  deleteWebhook,
  fetchDeliveries,
  fetchDestinations,
  fetchWebhooks,
  removeDestination,
  replayDelivery,
  rotateWebhookSecret,
  sendTestDelivery,
  updateWebhook,
} from '@/services/integrations/webhooks.service'
import type {
  NewWebhookInput,
  ReplayDeliveryInput,
  UpdateWebhookInput,
  Webhook,
  WebhookDelivery,
  WebhookDestination,
  WebhookWithSecret,
} from '@/types/integrations/webhooks.types'

/** Hôtes autorisés comme destinations des webhooks. */
export const useDestinationsQuery = (): UseQueryResult<WebhookDestination[], Error> =>
  useQuery<WebhookDestination[], Error>({
    queryKey: INTEGRATION_KEYS.destinations,
    queryFn: fetchDestinations,
  })

/** Actions sur les destinations : retirer un hôte désactive des webhooks, la liste des webhooks se recharge aussi. */
export const useDestinationMutations = (): DestinationMutations => {
  const queryClient = useQueryClient()
  const settle = (): Promise<void> => queryClient.invalidateQueries({ queryKey: ['integrations'] })

  return {
    add: useMutation({ mutationFn: addDestination, onSettled: settle }),
    remove: useMutation({ mutationFn: removeDestination, onSettled: settle }),
  }
}

/** Webhooks d'un projet. */
export const useWebhooksQuery = (projectId: string): UseQueryResult<Webhook[], Error> =>
  useQuery<Webhook[], Error>({
    queryKey: INTEGRATION_KEYS.webhooks(projectId),
    queryFn: (): Promise<Webhook[]> => fetchWebhooks(projectId),
  })

/** Dernières livraisons d'un webhook ; sans webhook choisi, rien n'est demandé. */
export const useDeliveriesQuery = (
  projectId: string,
  webhookId: string | null,
): UseQueryResult<WebhookDelivery[], Error> =>
  useQuery<WebhookDelivery[], Error>({
    queryKey: INTEGRATION_KEYS.deliveries(projectId, webhookId ?? ''),
    queryFn: (): Promise<WebhookDelivery[]> => fetchDeliveries(projectId, webhookId ?? ''),
    enabled: webhookId !== null,
    retry: false,
  })

/** Actions sur les webhooks d'un projet. La création et la rotation ne gardent pas leur réponse (le secret) en cache. */
export const useWebhookMutations = (projectId: string): WebhookMutations => {
  const queryClient = useQueryClient()
  const settle = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: INTEGRATION_KEYS.webhooks(projectId) })

  return {
    create: useMutation({
      mutationFn: (input: NewWebhookInput): Promise<WebhookWithSecret> =>
        createWebhook(projectId, input),
      onSettled: settle,
      gcTime: 0,
    }),
    update: useMutation({
      mutationFn: (input: UpdateWebhookInput): Promise<Webhook> => updateWebhook(projectId, input),
      onSettled: settle,
    }),
    remove: useMutation({
      mutationFn: (id: string): Promise<void> => deleteWebhook(projectId, id),
      onSettled: settle,
    }),
    rotate: useMutation({
      mutationFn: (id: string): Promise<WebhookWithSecret> => rotateWebhookSecret(projectId, id),
      onSettled: settle,
      gcTime: 0,
    }),
    test: useMutation({
      mutationFn: (id: string): Promise<void> => sendTestDelivery(projectId, id),
      onSettled: settle,
    }),
    replay: useMutation({
      mutationFn: (input: ReplayDeliveryInput): Promise<void> => replayDelivery(projectId, input),
      onSettled: settle,
    }),
  }
}
