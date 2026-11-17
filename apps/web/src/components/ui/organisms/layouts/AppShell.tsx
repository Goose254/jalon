// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/organisms/layouts/shell/Shell.module.css'
import { Sidebar } from '@/components/ui/organisms/layouts/shell/Sidebar'
import { Topbar } from '@/components/ui/organisms/layouts/shell/Topbar'
import { useShellCrumbs } from '@/components/ui/organisms/layouts/shell/useShellCrumbs'
import type { BreadcrumbItem } from '@/components/ui/organisms/types/layout.types'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSession } from '@/hooks/useSession'
import { useSignOut } from '@/hooks/useSignOut'
import { MOTION_CLASS } from '@/theme/motion'

/** Identifiant de la zone principale, cible du lien d'évitement. */
const MAIN_ID: string = 'contenu'

/**
 * Coque de l'application connectée : navigation latérale, barre du haut, zone principale qui remplit la hauteur.
 * La personne vient de la session ; le groupe « Administration » suit les permissions d'instance.
 */
export const AppShell = (): ReactElement => {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const signOut: () => Promise<void> = useSignOut()
  const user = useSession().data

  // Les onglets d'une même page (projet) gardent la page montée : la clé s'arrête au deuxième segment.
  const pageKey: string = pathname.split('/').slice(0, 3).join('/')
  const crumbs: BreadcrumbItem[] = useShellCrumbs(pathname)
  useDocumentTitle(
    crumbs
      .map((crumb: BreadcrumbItem): string => crumb.label)
      .reverse()
      .join(' - '),
  )

  return (
    <Box className={classes['shell']}>
      <a
        href={`#${MAIN_ID}`}
        className={classes['skip']}
      >
        {t('ui.skipToContent')}
      </a>
      <Sidebar />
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
          key={pageKey}
          className={`${classes['page']} ${MOTION_CLASS.rise}`}
        >
          <Outlet />
        </Box>
      </Box>
    </Box>
  )
}
