// -- Imports internes --
import { parsePageNotificationPage } from '@/schemas/spaces/spaces.schemas'
import { apiClient } from '@/services/api/client'
import { NOTIFICATION_PAGE_SIZE } from '@/services/notifications/notifications.service'
import type { PageNotificationPage } from '@/types/spaces/spaces.types'

/** Mentions de page, la plus récente d'abord, après le curseur donné. */
export const fetchPageNotifications = async (
  cursor: string | null,
  limit: number = NOTIFICATION_PAGE_SIZE,
  signal?: AbortSignal,
): Promise<PageNotificationPage> =>
  parsePageNotificationPage(
    await apiClient.get<unknown>('/page-notifications', {
      params: { cursor, limit },
      signal,
      redirectOnAuthError: false,
    }),
  )

export const markPageNotificationRead = async (id: string): Promise<void> => {
  await apiClient.post<void>(`/page-notifications/${encodeURIComponent(id)}/read`)
}

export const markAllPageNotificationsRead = async (): Promise<void> => {
  await apiClient.post<unknown>('/page-notifications/read-all')
}
