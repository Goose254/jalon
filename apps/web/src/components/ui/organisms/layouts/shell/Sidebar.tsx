// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { Box, FocusTrap } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'

// -- Imports internes --
import { Logo } from '@/components/ui/atoms/brand/Logo'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { ResizeHandle } from '@/components/ui/molecules/navigation/ResizeHandle'
import {
  ADMIN_NAV,
  WORKSPACE_NAV,
} from '@/components/ui/organisms/layouts/constants/shell.constants'
import { NavItem } from '@/components/ui/organisms/layouts/shell/NavItem'
import classes from '@/components/ui/organisms/layouts/shell/Shell.module.css'
import type { NavEntry, SidebarProps } from '@/components/ui/organisms/types/layout.types'
import { usePermissions } from '@/hooks/usePermissions'
import {
  SIDEBAR_WIDTH_DEFAULT,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  useDocsLayoutStore,
} from '@/store/useDocsLayoutStore'
import { DRAWER_QUERY } from '@/theme/breakpoints'
import type { DocsLayoutState } from '@/types/shell/docsLayout.types'

/** Début des adresses de l'administration. */
const ADMIN_PREFIX: string = '/administration/'

/**
 * Navigation latérale, la même sur tous les écrans : marque, « Espace de travail », section propre au contexte (l'arbre
 * des pages dans les documents) qui prend la hauteur restante, « Administration » repliable en bas. Chaque entrée
 * d'administration suit sa permission d'instance ; le groupe n'existe que si une entrée au moins est visible, et il
 * est déplié d'office hors des documents. Le fond et le jalon de l'entrée active appartiennent à chaque entrée (voir
 * `NavItem`). Le panneau se redimensionne et se replie en liseré ; sur un téléphone, une fenêtre étroite ou un écran
 * tactile moyen, il devient un tiroir fermé par défaut.
 */
export const Sidebar = ({ section }: SidebarProps): ReactElement => {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const { hasInstancePermission } = usePermissions()
  const docs: boolean = section !== undefined && section !== null
  const narrow: boolean =
    useMediaQuery(DRAWER_QUERY, undefined, { getInitialValueInEffect: false }) === true
  const [adminChoice, setAdminChoice] = useState<{ when: boolean; open: boolean } | null>(null)
  const width: number = useDocsLayoutStore((state: DocsLayoutState): number => state.sidebarWidth)
  const collapsed: boolean = useDocsLayoutStore(
    (state: DocsLayoutState): boolean => state.sidebarCollapsed,
  )
  const drawerOpen: boolean = useDocsLayoutStore(
    (state: DocsLayoutState): boolean => state.drawerOpen,
  )
  const adminEntries: readonly NavEntry[] = ADMIN_NAV.filter(
    (entry: NavEntry): boolean =>
      entry.permission === undefined || hasInstancePermission(entry.permission),
  )

  // L'arbre des pages veut la hauteur : l'administration est repliée d'office dans les documents, dépliée ailleurs et
  // sur l'une de ses pages. Le choix de la personne vaut tant que ce réglage d'office ne change pas.
  const adminDefault: boolean = !docs || pathname.startsWith(ADMIN_PREFIX)
  const adminOpen: boolean =
    adminChoice !== null && adminChoice.when === adminDefault ? adminChoice.open : adminDefault

  const renderEntries = (entries: readonly NavEntry[]): ReactElement[] =>
    entries.map((entry: NavEntry): ReactElement => (
      <NavItem
        key={entry.labelKey}
        label={t(entry.labelKey)}
        icon={entry.icon}
        to={entry.to}
      />
    ))

  const store = useDocsLayoutStore.getState

  if (collapsed && !narrow) {
    return (
      <Box
        component="nav"
        aria-label={t('shell.nav.label')}
        className={classes['nav']}
        data-rail=""
      >
        <button
          type="button"
          className={classes['railButton']}
          aria-label={t('shell.nav.expand')}
          title={t('shell.nav.expand')}
          onClick={(): void => store().toggleSidebar()}
        >
          <Icon name="chevR" />
        </button>
      </Box>
    )
  }

  const body: ReactElement = (
    <Box
      component="nav"
      aria-label={t('shell.nav.label')}
      className={classes['nav']}
      data-docs={docs ? '' : undefined}
      data-open={drawerOpen ? '' : undefined}
      inert={narrow && !drawerOpen}
    >
      <Box className={classes['brandRow']}>
        <Logo
          markSize={30}
          wordSize={26}
          lively
        />
        <button
          type="button"
          className={classes['railToggle']}
          aria-label={narrow ? t('ui.close') : t('shell.nav.collapse')}
          title={narrow ? t('ui.close') : t('shell.nav.collapse')}
          onClick={(): void => {
            if (narrow) {
              store().setDrawerOpen(false)
            } else {
              store().toggleSidebar()
            }
          }}
        >
          <Icon name={narrow ? 'x' : 'chevR'} />
        </button>
      </Box>
      <Box className={classes['group']}>
        <Box className={classes['groupLabel']}>{t('shell.nav.workspace')}</Box>
        {renderEntries(WORKSPACE_NAV)}
      </Box>
      <Box className={docs ? classes['docsSection'] : classes['pushDown']}>{section}</Box>
      {adminEntries.length > 0 && (
        <Box className={classes['group']}>
          <button
            type="button"
            className={classes['groupToggle']}
            aria-expanded={adminOpen}
            onClick={(): void => setAdminChoice({ when: adminDefault, open: !adminOpen })}
          >
            {t('shell.nav.administration')}
            <Icon name={adminOpen ? 'chevD' : 'chevU'} />
          </button>
          {adminOpen && renderEntries(adminEntries)}
        </Box>
      )}
      {!narrow && (
        <ResizeHandle
          value={width}
          min={SIDEBAR_WIDTH_MIN}
          max={SIDEBAR_WIDTH_MAX}
          label={t('shell.nav.resize')}
          onChange={(next: number): void => store().setSidebarWidth(next)}
          onReset={(): void => store().setSidebarWidth(SIDEBAR_WIDTH_DEFAULT)}
        />
      )}
    </Box>
  )

  return narrow ? <FocusTrap active={drawerOpen}>{body}</FocusTrap> : body
}
