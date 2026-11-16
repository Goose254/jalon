// -- Imports internes --
import type { NavEntry, ThemeChoice } from '@/components/ui/organisms/types/layout.types'
import { ROUTES } from '@/router/constants'

/** Entrées du groupe « Espace de travail » : aucune n'existe encore, elles s'affichent désactivées. */
export const WORKSPACE_NAV: readonly NavEntry[] = [
  { labelKey: 'shell.nav.projects', icon: 'folder' },
  { labelKey: 'shell.nav.boards', icon: 'board' },
  { labelKey: 'shell.nav.documents', icon: 'doc' },
]

/** Entrées du groupe « Administration », réservé aux administrateurs d'instance. */
export const ADMIN_NAV: readonly NavEntry[] = [
  { labelKey: 'shell.nav.users', icon: 'users', to: ROUTES.adminUsers },
  { labelKey: 'shell.nav.audit', icon: 'audit', to: ROUTES.adminAudit },
]

/** Clés de traduction du fil d'Ariane de chaque route de la coque. */
export const CRUMB_KEYS: Record<string, readonly string[]> = {
  [ROUTES.home]: ['shell.crumbs.home'],
  [ROUTES.adminUsers]: ['shell.crumbs.administration', 'shell.crumbs.users'],
  [ROUTES.adminAudit]: ['shell.crumbs.administration', 'shell.crumbs.audit'],
  [ROUTES.accountSecurity]: ['shell.crumbs.account', 'shell.crumbs.security'],
}

/** Choix de thème : clair, sombre, ou celui du système. */
export const THEME_CHOICES: readonly ThemeChoice[] = [
  { value: 'light', labelKey: 'shell.userMenu.themeLight', icon: 'sun' },
  { value: 'dark', labelKey: 'shell.userMenu.themeDark', icon: 'moon' },
  { value: 'auto', labelKey: 'shell.userMenu.themeAuto', icon: 'monitor' },
]
