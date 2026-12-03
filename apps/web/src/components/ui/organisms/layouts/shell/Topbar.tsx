// -- Imports bibliothèques --
import { useRef, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { Breadcrumb } from '@/components/ui/organisms/layouts/shell/Breadcrumb'
import classes from '@/components/ui/organisms/layouts/shell/Shell.module.css'
import { UserMenu } from '@/components/ui/organisms/layouts/shell/UserMenu'
import { NotificationBell } from '@/components/ui/organisms/layouts/shell/notifications/NotificationBell'
import { GlobalSearch } from '@/components/ui/organisms/layouts/shell/search/GlobalSearch'
import type { BreadcrumbItem } from '@/components/ui/organisms/types/layout.types'
import type { TopbarProps } from '@/components/ui/organisms/types/shell.types'
import { useSearchCollapse } from '@/hooks/useSearchCollapse'

/** Largeur de fenêtre sous laquelle la recherche reste un bouton : le champ déplié n'a plus de place à côté du reste. */
const PHONE_QUERY: string = '(max-width: 36rem)'

/**
 * Barre du haut : recherche globale, fil d'Ariane, cloche des notifications, menu de la personne connectée.
 * Quand le fil d'Ariane entier ne tient pas à côté du champ de recherche, celui-ci se replie en bouton.
 */
export const Topbar = ({
  crumbs,
  userName,
  userEmail,
  userId,
  userAvatar,
  onSignOut,
  onOpenNav,
}: TopbarProps): ReactElement => {
  const { t } = useTranslation()
  const bar = useRef<HTMLElement>(null)
  const phone: boolean = useMediaQuery(PHONE_QUERY) === true
  const measured: boolean = useSearchCollapse({
    bar,
    watch: crumbs.map((crumb: BreadcrumbItem): string => crumb.label).join('|'),
  })
  const collapsed: boolean = measured || phone

  return (
    <Box
      ref={bar}
      component="header"
      className={classes['topbar']}
    >
      {onOpenNav !== undefined && (
        <button
          type="button"
          className={classes['navToggle']}
          data-nav-toggle=""
          aria-label={t('shell.nav.open')}
          title={t('shell.nav.open')}
          onClick={onOpenNav}
        >
          <Icon name="menu" />
        </button>
      )}
      <GlobalSearch collapsed={collapsed} />
      <Breadcrumb items={crumbs} />
      <NotificationBell />
      <UserMenu
        name={userName}
        email={userEmail}
        id={userId}
        avatar={userAvatar}
        onSignOut={onSignOut}
      />
    </Box>
  )
}
