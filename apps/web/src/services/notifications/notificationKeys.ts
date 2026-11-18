/** Clés de cache des notifications de la personne connectée. */
export const NOTIFICATION_KEYS = {
  all: ['notifications'] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
  list: ['notifications', 'list'] as const,
  preferences: ['notifications', 'preferences'] as const,
  pageUnread: ['notifications', 'page-unread'] as const,
  pageList: ['notifications', 'page-list'] as const,
}
