// -- Imports bibliothèques --
import { useId, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Popover } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { NotificationPanel } from '@/components/ui/organisms/layouts/shell/notifications/NotificationPanel'
import classes from '@/components/ui/organisms/layouts/shell/notifications/Notifications.module.css'
import { useTotalUnread } from '@/hooks/notifications/useNotificationQueries'

/** Au-delà, le badge écrit « 99+ » ; le nom du bouton garde le nombre exact. */
const BADGE_MAX: number = 99

/**
 * Cloche de la barre du haut : le nombre de non lues en badge, le panneau des notifications en fenêtre qui
 * s'ouvre dessous. Le nom du bouton dit le nombre en toutes lettres ; Échap ferme le panneau et le focus revient
 * sur la cloche. Sans réponse du serveur, la cloche reste utilisable sans badge.
 */
export const NotificationBell = (): ReactElement => {
  const { t } = useTranslation()
  const [opened, setOpened] = useState<boolean>(false)
  const titleId: string = useId()
  const unread: number | undefined = useTotalUnread()

  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-end"
      offset={6}
      trapFocus
      returnFocus
      closeOnEscape
      transitionProps={{ duration: 0 }}
      classNames={{ dropdown: classes['dropdown'] }}
    >
      <Popover.Target>
        <Box
          component="button"
          type="button"
          className={classes['bell']}
          data-notification-bell=""
          aria-haspopup="dialog"
          aria-expanded={opened}
          aria-label={
            unread === undefined
              ? t('shell.topbar.notifications')
              : t('shell.topbar.bell', { count: unread })
          }
          onClick={(): void => setOpened((current: boolean): boolean => !current)}
        >
          <Icon name="bell" />
          {unread !== undefined && unread > 0 && (
            <span
              className={classes['badge']}
              aria-hidden="true"
            >
              {unread > BADGE_MAX ? `${BADGE_MAX}+` : unread}
            </span>
          )}
        </Box>
      </Popover.Target>
      <Popover.Dropdown aria-labelledby={titleId}>
        <NotificationPanel
          titleId={titleId}
          unread={unread ?? 0}
          onClose={(): void => setOpened(false)}
        />
      </Popover.Dropdown>
    </Popover>
  )
}
