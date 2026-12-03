// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/home/Home.module.css'
import type { NotificationsBlockProps } from '@/pages/home/home.types'
import { ticketPath } from '@/router/constants'
import type { HomeNotification } from '@/types/overview/home.types'
import { formatRelative } from '@/utils/date.utils'

/** Ouvre le panneau des notifications de la barre du haut : la cloche porte `data-notification-bell`. */
const openBell = (): void => {
  document.querySelector<HTMLElement>('[data-notification-bell]')?.click()
}

/** Les mentions et assignations non lues : un résumé, les plus récentes, et le lien vers la cloche. */
export const NotificationsBlock = ({
  unread,
  pageMentions,
  items,
}: NotificationsBlockProps): ReactElement => {
  const { t } = useTranslation('overview')
  const total: number = unread + pageMentions

  return (
    <Card
      title={t('home.notifications.title')}
      titleBadge={total > 0 ? <StatusBadge tone="info">{total}</StatusBadge> : undefined}
    >
      <Box className={classes['body']}>
        {total === 0 ? (
          <Box className={classes['help']}>
            <p className={classes['empty']}>{t('home.notifications.empty')}</p>
            <p className={classes['note']}>{t('home.notifications.emptyHint')}</p>
          </Box>
        ) : (
          <>
            <p className={classes['latest']}>
              {t('home.notifications.summary', { tickets: unread, pages: pageMentions })}
            </p>
            <ul className={classes['list']}>
              {items.map((item: HomeNotification): ReactElement => (
                <li
                  key={item.id}
                  className={classes['item']}
                >
                  <span className={classes['kind']}>
                    {t(`home.notifications.kinds.${item.kind}`)}
                  </span>
                  <Link
                    className={classes['title']}
                    to={ticketPath(item.issue.projectId, item.issue.number)}
                  >
                    {`${item.issue.key} ${item.issue.title}`}
                  </Link>
                  <span className={classes['meta']}>{formatRelative(item.createdAt)}</span>
                </li>
              ))}
            </ul>
            <SecondaryButton
              size="sm"
              onClick={openBell}
            >
              {t('home.notifications.open')}
            </SecondaryButton>
          </>
        )}
      </Box>
    </Card>
  )
}
