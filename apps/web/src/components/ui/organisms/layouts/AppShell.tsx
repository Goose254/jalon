// -- Imports bibliothèques --
import { useEffect, useRef, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ShellKeyboard } from '@/components/ui/organisms/command/ShellKeyboard'
import classes from '@/components/ui/organisms/layouts/shell/Shell.module.css'
import { Sidebar } from '@/components/ui/organisms/layouts/shell/Sidebar'
import { Topbar } from '@/components/ui/organisms/layouts/shell/Topbar'
import { pageKeyOf } from '@/components/ui/organisms/layouts/shell/pageKey.utils'
import { useNavMotion } from '@/components/ui/organisms/layouts/shell/useNavMotion'
import { useShellCrumbs } from '@/components/ui/organisms/layouts/shell/useShellCrumbs'
import type { AppShellProps, BreadcrumbItem } from '@/components/ui/organisms/types/layout.types'
import { useApplyPreferences } from '@/hooks/useApplyPreferences'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSession } from '@/hooks/useSession'
import { useSignOut } from '@/hooks/useSignOut'
import { useDocsLayoutStore } from '@/store/useDocsLayoutStore'
import { MOTION_CLASS } from '@/theme/motion'
import type { DocsLayoutState } from '@/types/shell/docsLayout.types'
import { projectIdOfPath, rememberProject } from '@/utils/startPage.utils'

/** Identifiant de la zone principale, cible du lien d'évitement. */
const MAIN_ID: string = 'contenu'

/** Largeur du panneau de navigation replié en liseré, en pixels. */
const RAIL_WIDTH: number = 44

/**
 * Coque de l'application connectée : navigation latérale, barre du haut, zone principale qui remplit la hauteur.
 * La personne vient de la session ; le groupe « Administration » suit les permissions d'instance. La navigation a la
 * même largeur partout, réglée par la personne ; dans un espace documentaire (`sidebarSection` donnée), elle porte en
 * plus l'arbre des pages, et le mode concentration masque la navigation et la barre du haut.
 */
export const AppShell = ({ sidebarSection }: AppShellProps): ReactElement => {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const signOut: () => Promise<void> = useSignOut()
  const user = useSession().data
  useApplyPreferences(user)
  const docs: boolean = sidebarSection !== undefined && sidebarSection !== null
  const width: number = useDocsLayoutStore((state: DocsLayoutState): number => state.sidebarWidth)
  const collapsed: boolean = useDocsLayoutStore(
    (state: DocsLayoutState): boolean => state.sidebarCollapsed,
  )
  const focusMode: boolean = useDocsLayoutStore((state: DocsLayoutState): boolean => state.focus)
  const drawerOpen: boolean = useDocsLayoutStore(
    (state: DocsLayoutState): boolean => state.drawerOpen,
  )
  const focus: boolean = docs && focusMode
  const navMoving: boolean = useNavMotion(collapsed)

  const pageKey: string = pageKeyOf(pathname)
  const crumbs: BreadcrumbItem[] = useShellCrumbs(pathname)
  useDocumentTitle(
    crumbs
      .map((crumb: BreadcrumbItem): string => crumb.label)
      .reverse()
      .join(' - '),
  )

  useEffect((): void => {
    useDocsLayoutStore.getState().load(user?.id ?? 'anonymous')
  }, [user?.id])

  // Le dernier projet ouvert sert de page de départ à qui l'a choisi.
  useEffect((): void => {
    const projectId: string | null = projectIdOfPath(pathname)
    if (projectId !== null) {
      rememberProject(projectId)
    }
  }, [pathname])

  // Un changement de page referme le tiroir.
  useEffect((): void => {
    useDocsLayoutStore.getState().setDrawerOpen(false)
  }, [pathname])

  // Le tiroir refermé rend le focus au bouton qui l'a ouvert, sauf quand un changement de page l'a refermé.
  const wasOpen = useRef<boolean>(false)
  useEffect((): void => {
    if (wasOpen.current && !drawerOpen) {
      document.querySelector<HTMLElement>('[data-nav-toggle]')?.focus()
    }
    wasOpen.current = drawerOpen
  }, [drawerOpen])

  // Échap ferme le tiroir ouvert, où que soit le focus, sauf quand une fenêtre ou un menu a déjà pris la touche.
  useEffect((): (() => void) | undefined => {
    if (!drawerOpen) {
      return undefined
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault()
        useDocsLayoutStore.getState().setDrawerOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)

    return (): void => window.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen])

  // Échap quitte le mode concentration, sauf quand une fenêtre ou un menu a déjà pris la touche.
  useEffect((): (() => void) | undefined => {
    if (!focus) {
      return undefined
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        useDocsLayoutStore.getState().setFocus(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)

    return (): void => window.removeEventListener('keydown', onKeyDown)
  }, [focus])

  return (
    <Box
      className={classes['shell']}
      data-docs={docs ? '' : undefined}
      data-focus={focus ? '' : undefined}
      data-drawer={drawerOpen ? '' : undefined}
      data-nav-moving={navMoving ? '' : undefined}
      style={{
        // La largeur choisie vaut pour tous les écrans et suit la taille du texte : les libellés gardent leur place.
        ['--jl-nav-w' as string]: `calc(${collapsed ? RAIL_WIDTH : width}px * var(--jl-text-scale, 1))`,
      }}
    >
      <a
        href={`#${MAIN_ID}`}
        className={classes['skip']}
      >
        {t('ui.skipToContent')}
      </a>
      <ShellKeyboard />
      <Sidebar section={sidebarSection} />
      <Topbar
        crumbs={crumbs}
        userName={user?.displayName ?? ''}
        userEmail={user?.email ?? ''}
        userId={user?.id}
        userAvatar={user?.avatar}
        onSignOut={(): void => void signOut()}
        onOpenNav={(): void => useDocsLayoutStore.getState().setDrawerOpen(true)}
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
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        className={classes['scrim']}
        onClick={(): void => useDocsLayoutStore.getState().setDrawerOpen(false)}
      />
    </Box>
  )
}
