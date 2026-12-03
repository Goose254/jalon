// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import { GitlabMark } from '@/components/ui/atoms/brand/GitlabMark'
import { ApplicationBadge } from '@/components/ui/atoms/feedback/ApplicationBadge'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import classes from '@/components/ui/organisms/layouts/shell/notifications/Notifications.module.css'
import type { NotificationItemProps } from '@/components/ui/organisms/types/shell.types'
import { ticketPath } from '@/router/constants'
import { formatRelative } from '@/utils/date.utils'

/**
 * Une notification : une phrase par nature d'événement, le titre du ticket, la date relative. Une notification
 * non lue porte un point et le mot « Non lue » ; le clic l'ouvre sur le ticket.
 */
export const NotificationItem = ({ notification, onOpen }: NotificationItemProps): ReactElement => {
  const { t } = useTranslation()
  const { kind, issue, actor, source, read, createdAt } = notification

  return (
    <li>
      <Link
        to={ticketPath(issue.projectId, issue.number)}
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
          <span
            className={classes['sentence']}
            title={source?.mergeRequest.title}
          >
            {source !== undefined && actor === null && kind === 'status_changed' && (
              <GitlabMark
                size={14}
                className={classes['sourceMark']}
              />
            )}
            {actor === null && kind === 'status_changed'
              ? source === undefined
                ? t('shell.notifications.kind.status_changed_system', { key: issue.key })
                : t('shell.notifications.kind.status_changed_gitlab', {
                    status: source.toStatus,
                    iid: source.mergeRequest.iid,
                    repository: source.mergeRequest.repository,
                  })
              : t(`shell.notifications.kind.${kind}`, {
                  actor: actor?.displayName ?? t('shell.notifications.unknownActor'),
                  key: issue.key,
                })}
          </span>
          <span className={classes['ticketTitle']}>{issue.title}</span>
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
