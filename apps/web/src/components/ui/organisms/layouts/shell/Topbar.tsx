// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Breadcrumb } from '@/components/ui/organisms/layouts/shell/Breadcrumb'
import classes from '@/components/ui/organisms/layouts/shell/Shell.module.css'
import { UserMenu } from '@/components/ui/organisms/layouts/shell/UserMenu'
import { NotificationBell } from '@/components/ui/organisms/layouts/shell/notifications/NotificationBell'
import { GlobalSearch } from '@/components/ui/organisms/layouts/shell/search/GlobalSearch'
import type { TopbarProps } from '@/components/ui/organisms/types/shell.types'

/** Barre du haut : recherche globale, fil d'Ariane, cloche des notifications, menu de la personne connectée. */
export const Topbar = ({ crumbs, userName, userEmail, onSignOut }: TopbarProps): ReactElement => {
  return (
    <Box
      component="header"
      className={classes['topbar']}
    >
      <GlobalSearch />
      <Breadcrumb items={crumbs} />
      <Box className={classes['grow']} />
      <NotificationBell />
      <UserMenu
        name={userName}
        email={userEmail}
        onSignOut={onSignOut}
      />
    </Box>
  )
}
