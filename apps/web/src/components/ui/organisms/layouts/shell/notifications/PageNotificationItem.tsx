// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import { ApplicationBadge } from '@/components/ui/atoms/feedback/ApplicationBadge'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import classes from '@/components/ui/organisms/layouts/shell/notifications/Notifications.module.css'
import type { PageNotificationItemProps } from '@/components/ui/organisms/types/shell.types'
import { spacePagePath } from '@/router/constants'
import { formatRelative } from '@/utils/date.utils'

/** Une mention dans une page : une phrase, le titre de la page, la date relative ; le clic ouvre la page. */
export const PageNotificationItem = ({
  notification,
  onOpen,
}: PageNotificationItemProps): ReactElement => {
  const { t } = useTranslation()
  const { page, actor, read, createdAt } = notification

  return (
    <li>
      <Link
        to={spacePagePath(page.spaceKey, page.id)}
        className={classes['item']}
        data-unread={read ? undefined : ''}
        onClick={(): void => onOpen(notification)}
      >
        <span
          className={classes['dot']}
          aria-hidden="true"
        />
        {actor !== null && (
          <UserAvatar
            person={actor}
            size="sm"
          />
        )}
        <span className={classes['itemBody']}>
          <span className={classes['sentence']}>
            {t('shell.notifications.pageMentioned', {
              actor: actor?.displayName ?? t('shell.notifications.unknownActor'),
            })}
          </span>
          <span className={classes['ticketTitle']}>{page.title}</span>
          <span className={classes['meta']}>
            {actor?.kind === 'service_account' && <ApplicationBadge />}
            <time dateTime={createdAt}>{formatRelative(createdAt)}</time>
            {!read && (
              <span className={classes['unreadTag']}>{t('shell.notifications.unread')}</span>
            )}
          </span>
        </span>
      </Link>
    </li>
  )
}
