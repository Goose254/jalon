// -- Imports bibliothèques --
import {
  useMutation,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
} from '@tanstack/react-query'

// -- Imports internes --
import { NOTIFICATION_KEYS } from '@/services/notifications/notificationKeys'
import {
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
} from '@/services/notifications/notifications.service'
import {
  markAllPageNotificationsRead,
  markPageNotificationRead,
} from '@/services/spaces/pageNotifications.service'
import type {
  NotificationPreferences,
  NotificationPreferencesChange,
} from '@/types/notifications/notifications.types'

const refreshNotifications = (client: QueryClient): Promise<void> =>
  client.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all })

/** Marque une notification lue ; le compteur et la liste sont relus quand le serveur a répondu. */
export const useMarkRead = (): UseMutationResult<void, Error, string> => {
  const client: QueryClient = useQueryClient()

  return useMutation<void, Error, string>({
    mutationFn: markNotificationRead,
    onSettled: (): Promise<void> => refreshNotifications(client),
  })
}

/** Marque une mention de page lue. */
export const useMarkPageRead = (): UseMutationResult<void, Error, string> => {
  const client: QueryClient = useQueryClient()

  return useMutation<void, Error, string>({
    mutationFn: markPageNotificationRead,
    onSettled: (): Promise<void> => refreshNotifications(client),
  })
}

/** Marque toutes les notifications lues, celles des tickets et les mentions de page. */
export const useMarkAllRead = (): UseMutationResult<void, Error, void> => {
  const client: QueryClient = useQueryClient()

  return useMutation<void, Error, void>({
    mutationFn: async (): Promise<void> => {
      await markAllNotificationsRead()
      // Les mentions de page sont une autre source : leur échec ne défait pas la lecture des tickets.
      await markAllPageNotificationsRead().catch((): undefined => undefined)
    },
    onSettled: (): Promise<void> => refreshNotifications(client),
  })
}

/** Change les courriels de notification ; la réponse du serveur remplace la copie en cache. */
export const useUpdatePreferences = (): UseMutationResult<
  NotificationPreferences,
  Error,
  NotificationPreferencesChange
> => {
  const client: QueryClient = useQueryClient()

  return useMutation<NotificationPreferences, Error, NotificationPreferencesChange>({
    mutationFn: updateNotificationPreferences,
    onSuccess: (saved: NotificationPreferences): void => {
      client.setQueryData(NOTIFICATION_KEYS.preferences, saved)
    },
  })
}
