// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CRUMB_KEYS } from '@/components/ui/organisms/layouts/constants/shell.constants'
import classes from '@/components/ui/organisms/layouts/shell/Shell.module.css'
import { Sidebar } from '@/components/ui/organisms/layouts/shell/Sidebar'
import { Topbar } from '@/components/ui/organisms/layouts/shell/Topbar'
import { useSession } from '@/hooks/useSession'
import { useSignOut } from '@/hooks/useSignOut'
import { MOTION_CLASS } from '@/theme/motion'

/** Identifiant de la zone principale, cible du lien d'évitement. */
const MAIN_ID: string = 'contenu'

/**
 * Coque de l'application connectée : navigation latérale, barre du haut, zone principale limitée à 960 px.
 * La personne vient de la session ; le groupe « Administration » n'existe que pour un administrateur d'instance.
 */
export const AppShell = (): ReactElement => {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const signOut: () => Promise<void> = useSignOut()
  const user = useSession().data

  const crumbs: string[] = (CRUMB_KEYS[pathname] ?? []).map((key: string): string =>
    t(key as 'shell.crumbs.home'),
  )

  return (
    <Box className={classes['shell']}>
      <a
        href={`#${MAIN_ID}`}
        className={classes['skip']}
      >
        {t('ui.skipToContent')}
      </a>
      <Sidebar showAdministration={user?.isInstanceAdmin ?? false} />
      <Topbar
        crumbs={crumbs}
        userName={user?.displayName ?? ''}
        userEmail={user?.email ?? ''}
        onSignOut={(): void => void signOut()}
      />
      <Box
        component="main"
        id={MAIN_ID}
        tabIndex={-1}
        className={classes['main']}
      >
        <Box
          key={pathname}
          className={`${classes['page']} ${MOTION_CLASS.rise}`}
        >
          <Outlet />
        </Box>
      </Box>
    </Box>
  )
}
