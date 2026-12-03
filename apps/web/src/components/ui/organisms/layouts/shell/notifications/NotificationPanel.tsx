// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { NotificationItem } from '@/components/ui/organisms/layouts/shell/notifications/NotificationItem'
import classes from '@/components/ui/organisms/layouts/shell/notifications/Notifications.module.css'
import { PageNotificationItem } from '@/components/ui/organisms/layouts/shell/notifications/PageNotificationItem'
import type {
  MergedNotification,
  NotificationPanelProps,
} from '@/components/ui/organisms/types/shell.types'
import {
  useMarkAllRead,
  useMarkPageRead,
  useMarkRead,
} from '@/hooks/notifications/useNotificationMutations'
import {
  useNotificationsQuery,
  usePageNotificationsQuery,
} from '@/hooks/notifications/useNotificationQueries'
import type { AppNotification, NotificationPage } from '@/types/notifications/notifications.types'
import type { PageNotification, PageNotificationPage } from '@/types/spaces/spaces.types'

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
  const pageQuery = usePageNotificationsQuery(true)
  const markRead = useMarkRead()
  const markPageRead = useMarkPageRead()
  const markAll = useMarkAllRead()
  const notifications: AppNotification[] =
    query.data?.pages.flatMap((page: NotificationPage): AppNotification[] => page.notifications) ??
    []
  const mentions: PageNotification[] =
    pageQuery.data?.pages.flatMap(
      (page: PageNotificationPage): PageNotification[] => page.notifications,
    ) ?? []
  // Deux sources, une seule liste : par date décroissante, quelle que soit l'origine.
  const merged: MergedNotification[] = [
    ...notifications.map((notification: AppNotification): MergedNotification => ({
      source: 'issue',
      notification,
    })),
    ...mentions.map((notification: PageNotification): MergedNotification => ({
      source: 'page',
      notification,
    })),
  ].sort(
    (a: MergedNotification, b: MergedNotification): number =>
      new Date(b.notification.createdAt).getTime() - new Date(a.notification.createdAt).getTime(),
  )
  const hasNext: boolean = query.hasNextPage || pageQuery.hasNextPage
  const fetchingNext: boolean = query.isFetchingNextPage || pageQuery.isFetchingNextPage

  const open = (notification: AppNotification): void => {
    if (!notification.read) {
      markRead.mutate(notification.id)
    }
    onClose()
  }

  const openPage = (notification: PageNotification): void => {
    if (!notification.read) {
      markPageRead.mutate(notification.id)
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
        <LoadingState
          variant="section"
          label={t('shell.notifications.loading')}
        />
      )}
      {query.isSuccess && merged.length === 0 && (
        <p className={classes['empty']}>{t('shell.notifications.empty')}</p>
      )}
      {merged.length > 0 && (
        <ul
          className={classes['list']}
          aria-label={t('shell.notifications.list')}
        >
          {merged.map((entry: MergedNotification): ReactElement =>
            entry.source === 'issue' ? (
              <NotificationItem
                key={`issue-${entry.notification.id}`}
                notification={entry.notification}
                onOpen={open}
              />
            ) : (
              <PageNotificationItem
                key={`page-${entry.notification.id}`}
                notification={entry.notification}
                onOpen={openPage}
              />
            ),
          )}
        </ul>
      )}
      {hasNext && (
        <Box className={classes['more']}>
          <SecondaryButton
            size="sm"
            loading={fetchingNext}
            onClick={(): void => {
              if (query.hasNextPage) {
                void query.fetchNextPage()
              }
              if (pageQuery.hasNextPage) {
                void pageQuery.fetchNextPage()
              }
            }}
          >
            {t('shell.notifications.loadMore')}
          </SecondaryButton>
        </Box>
      )}
    </Box>
  )
}
