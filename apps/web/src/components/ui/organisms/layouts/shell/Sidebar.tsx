// -- Imports bibliothèques --
import { useState, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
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
import type { DocsLayoutState } from '@/types/shell/docsLayout.types'

/** Largeur de fenêtre sous laquelle la navigation des documents devient un tiroir. */
const NARROW_QUERY: string = '(max-width: 56rem)'

/**
 * Navigation latérale : « Espace de travail » en haut, « Administration » épinglée en bas. Chaque entrée
 * d'administration suit sa permission d'instance ; le groupe n'existe que si une entrée au moins est visible.
 * Le fond et le jalon de l'entrée active appartiennent à chaque entrée (voir `NavItem`) : rien ne traverse la liste.
 * Avec une `section` (l'arbre des pages d'un espace), les entrées se resserrent, l'administration se replie en une
 * ligne qui se déplie à la demande, la section remplit la hauteur restante, et le panneau se redimensionne, se replie
 * en liseré ou, en fenêtre étroite, devient un tiroir.
 */
export const Sidebar = ({ section }: SidebarProps): ReactElement => {
  const { t } = useTranslation()
  const { hasInstancePermission } = usePermissions()
  const docs: boolean = section !== undefined && section !== null
  const narrow: boolean = useMediaQuery(NARROW_QUERY) === true
  const [adminOpen, setAdminOpen] = useState<boolean>(false)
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

  if (docs && collapsed && !narrow) {
    return (
      <Box
        component="nav"
        aria-label={t('shell.nav.label')}
        className={classes['nav']}
        data-docs=""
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
      data-open={docs && drawerOpen ? '' : undefined}
      inert={docs && narrow && !drawerOpen}
      onKeyDown={(event: KeyboardEvent<HTMLElement>): void => {
        if (event.key === 'Escape' && narrow && drawerOpen) {
          event.stopPropagation()
          store().setDrawerOpen(false)
        }
      }}
    >
      <Box className={classes['brandRow']}>
        <Logo
          markSize={30}
          wordSize={26}
        />
        {docs && (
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
        )}
      </Box>
      <Box className={classes['group']}>
        <Box className={classes['groupLabel']}>{t('shell.nav.workspace')}</Box>
        {renderEntries(WORKSPACE_NAV)}
      </Box>
      {docs ? (
        <Box className={classes['docsSection']}>{section}</Box>
      ) : (
        <Box className={classes['pushDown']} />
      )}
      {adminEntries.length > 0 && (
        <Box className={classes['group']}>
          {docs ? (
            <button
              type="button"
              className={classes['groupToggle']}
              aria-expanded={adminOpen}
              onClick={(): void => setAdminOpen((open: boolean): boolean => !open)}
            >
              {t('shell.nav.administration')}
              <Icon name={adminOpen ? 'chevD' : 'chevU'} />
            </button>
          ) : (
            <Box className={classes['groupLabel']}>{t('shell.nav.administration')}</Box>
          )}
          {(!docs || adminOpen) && renderEntries(adminEntries)}
        </Box>
      )}
      {docs && !narrow && (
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

  return docs && narrow ? <FocusTrap active={drawerOpen}>{body}</FocusTrap> : body
}
