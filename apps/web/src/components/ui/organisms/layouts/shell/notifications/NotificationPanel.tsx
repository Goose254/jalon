// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { NotificationItem } from '@/components/ui/organisms/layouts/shell/notifications/NotificationItem'
import classes from '@/components/ui/organisms/layouts/shell/notifications/Notifications.module.css'
import type { NotificationPanelProps } from '@/components/ui/organisms/types/shell.types'
import { useMarkAllRead, useMarkRead } from '@/hooks/notifications/useNotificationMutations'
import { useNotificationsQuery } from '@/hooks/notifications/useNotificationQueries'
import type { AppNotification, NotificationPage } from '@/types/notifications/notifications.types'

/**
 * Contenu du panneau des notifications : la plus récente d'abord, « Tout marquer comme lu » et « Charger plus ».
 * Les notifications ne se lisent que panneau ouvert ; vide et en échec ont leur texte.
 */
export const NotificationPanel = ({
  unread,
  titleId,
  onClose,
}: NotificationPanelProps): ReactElement => {
  const { t } = useTranslation()
  const query = useNotificationsQuery(true)
  const markRead = useMarkRead()
  const markAll = useMarkAllRead()
  const notifications: AppNotification[] =
    query.data?.pages.flatMap((page: NotificationPage): AppNotification[] => page.notifications) ??
    []

  const open = (notification: AppNotification): void => {
    if (!notification.read) {
      markRead.mutate(notification.id)
    }
    onClose()
  }

  return (
    <Box className={classes['panel']}>
      <Box className={classes['head']}>
        <h2
          id={titleId}
          className={classes['title']}
        >
          {t('shell.notifications.title')}
        </h2>
        <SecondaryButton
          size="sm"
          disabled={unread === 0}
          loading={markAll.isPending}
          onClick={(): void => markAll.mutate()}
        >
          {t('shell.notifications.markAll')}
        </SecondaryButton>
      </Box>
      {query.isError && (
        <Box className={classes['state']}>
          <InlineAlert tone="danger">{t('shell.notifications.failed')}</InlineAlert>
          <SecondaryButton
            size="sm"
            onClick={(): void => void query.refetch()}
          >
            {t('shell.notifications.retry')}
          </SecondaryButton>
        </Box>
      )}
      {query.isPending && (
        <p
          className={classes['empty']}
          role="status"
        >
          {t('shell.notifications.loading')}
        </p>
      )}
      {query.isSuccess && notifications.length === 0 && (
        <p className={classes['empty']}>{t('shell.notifications.empty')}</p>
      )}
      {notifications.length > 0 && (
        <ul
          className={classes['list']}
          aria-label={t('shell.notifications.list')}
        >
          {notifications.map((notification: AppNotification): ReactElement => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onOpen={open}
            />
          ))}
        </ul>
      )}
      {query.hasNextPage && (
        <Box className={classes['more']}>
          <SecondaryButton
            size="sm"
            loading={query.isFetchingNextPage}
            onClick={(): void => void query.fetchNextPage()}
          >
            {t('shell.notifications.loadMore')}
          </SecondaryButton>
        </Box>
      )}
    </Box>
  )
}
