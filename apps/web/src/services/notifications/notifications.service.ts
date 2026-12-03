// -- Imports internes --
import {
  parseNotificationPage,
  parsePreferences,
  parseUnreadCount,
} from '@/schemas/notifications/notifications.schemas'
import { apiClient } from '@/services/api/client'
import type {
  NotificationPage,
  NotificationPreferences,
  NotificationPreferencesChange,
} from '@/types/notifications/notifications.types'

/** Nombre de notifications demandées par page du panneau. */
export const NOTIFICATION_PAGE_SIZE: number = 20

/** Une page de notifications, la plus récente d'abord, après le curseur donné. */
export const fetchNotifications = async (cursor: string | null): Promise<NotificationPage> =>
  parseNotificationPage(
    await apiClient.get<unknown>('/notifications', {
      params: { cursor, limit: NOTIFICATION_PAGE_SIZE },
    }),
  )

/** Nombre de notifications non lues ; un 401 n'est pas redirigé, la session se règle ailleurs. */
export const fetchUnreadCount = async (signal?: AbortSignal): Promise<number> =>
  parseUnreadCount(
    await apiClient.get<unknown>('/notifications/unread-count', {
      signal,
      redirectOnAuthError: false,
    }),
  )

export const markNotificationRead = async (id: string): Promise<void> => {
  await apiClient.post<void>(`/notifications/${encodeURIComponent(id)}/read`)
}

export const markAllNotificationsRead = async (): Promise<void> => {
  await apiClient.post<unknown>('/notifications/read-all')
}

export const fetchNotificationPreferences = async (): Promise<NotificationPreferences> =>
  parsePreferences(await apiClient.get<unknown>('/account/notifications'))

export const updateNotificationPreferences = async (
  change: NotificationPreferencesChange,
): Promise<NotificationPreferences> =>
  parsePreferences(await apiClient.patch<unknown>('/account/notifications', change))
