// -- Imports bibliothèques --
import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseQueryResult,
} from '@tanstack/react-query'

// -- Imports internes --
import { NOTIFICATION_KEYS } from '@/services/notifications/notificationKeys'
import {
  fetchNotificationPreferences,
  fetchNotifications,
  fetchUnreadCount,
} from '@/services/notifications/notifications.service'
import type {
  NotificationPage,
  NotificationPreferences,
} from '@/types/notifications/notifications.types'

/** Intervalle entre deux lectures du nombre de notifications non lues, en millisecondes. */
export const UNREAD_POLL_MS: number = 60_000

/**
 * Nombre de notifications non lues. Relu toutes les minutes tant que l'onglet est visible et au retour sur la
 * fenêtre, jamais en arrière-plan.
 */
export const useUnreadCount = (): UseQueryResult<number, Error> =>
  useQuery<number, Error>({
    queryKey: NOTIFICATION_KEYS.unreadCount,
    queryFn: ({ signal }: { signal: AbortSignal }): Promise<number> => fetchUnreadCount(signal),
    refetchInterval: UNREAD_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    staleTime: UNREAD_POLL_MS / 2,
    retry: false,
  })

/** Notifications de la personne, la plus récente d'abord, par pages ; lues seulement panneau ouvert. */
export const useNotificationsQuery = (
  enabled: boolean,
): UseInfiniteQueryResult<InfiniteData<NotificationPage, string | null>, Error> =>
  useInfiniteQuery<
    NotificationPage,
    Error,
    InfiniteData<NotificationPage, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: NOTIFICATION_KEYS.list,
    queryFn: ({ pageParam }: { pageParam: string | null }): Promise<NotificationPage> =>
      fetchNotifications(pageParam),
    initialPageParam: null,
    getNextPageParam: (last: NotificationPage): string | null => last.nextCursor,
    enabled,
    // Chaque ouverture du panneau relit la première page.
    staleTime: 0,
    refetchOnMount: 'always',
  })

/** Courriels de notification du compte. */
export const useNotificationPreferences = (): UseQueryResult<NotificationPreferences, Error> =>
  useQuery<NotificationPreferences, Error>({
    queryKey: NOTIFICATION_KEYS.preferences,
    queryFn: fetchNotificationPreferences,
  })
