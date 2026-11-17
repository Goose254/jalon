// -- Imports bibliothèques --
import { useRef, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Logo } from '@/components/ui/atoms/brand/Logo'
import {
  ADMIN_NAV,
  WORKSPACE_NAV,
} from '@/components/ui/organisms/layouts/constants/shell.constants'
import { NavItem } from '@/components/ui/organisms/layouts/shell/NavItem'
import classes from '@/components/ui/organisms/layouts/shell/Shell.module.css'
import type { NavEntry } from '@/components/ui/organisms/types/layout.types'
import { usePermissions } from '@/hooks/usePermissions'
import { useSlidingMarker } from '@/hooks/useSlidingMarker'

/**
 * Navigation latérale : « Espace de travail » en haut, « Administration » épinglée en bas. Chaque entrée
 * d'administration suit sa permission d'instance ; le groupe n'existe que si une entrée au moins est visible.
 * Le jalon de l'entrée active et son fond sont des éléments uniques qui voyagent d'une entrée à l'autre, même
 * d'un groupe à l'autre.
 */
export const Sidebar = (): ReactElement => {
  const { t } = useTranslation()
  const { hasInstancePermission } = usePermissions()
  const { pathname } = useLocation()
  const nav = useRef<HTMLElement>(null)
  const adminEntries: readonly NavEntry[] = ADMIN_NAV.filter(
    (entry: NavEntry): boolean =>
      entry.permission === undefined || hasInstancePermission(entry.permission),
  )

  useSlidingMarker({
    container: nav,
    target: '[aria-current="page"]',
    items: 'a',
    watch: `${pathname}|${adminEntries.length}`,
  })

  const renderEntries = (entries: readonly NavEntry[]): ReactElement[] =>
    entries.map((entry: NavEntry): ReactElement => (
      <NavItem
        key={entry.labelKey}
        label={t(entry.labelKey)}
        icon={entry.icon}
        to={entry.to}
      />
    ))

  return (
    <Box
      ref={nav}
      component="nav"
      aria-label={t('shell.nav.label')}
      className={classes['nav']}
    >
      <span
        className={classes['navPill']}
        aria-hidden="true"
      />
      <span
        className={classes['navMarker']}
        aria-hidden="true"
      />
      <Box className={classes['brandRow']}>
        <Logo
          markSize={30}
          wordSize={26}
        />
      </Box>
      <Box className={classes['group']}>
        <Box className={classes['groupLabel']}>{t('shell.nav.workspace')}</Box>
        {renderEntries(WORKSPACE_NAV)}
      </Box>
      <Box className={classes['pushDown']} />
      {adminEntries.length > 0 && (
        <Box className={classes['group']}>
          <Box className={classes['groupLabel']}>{t('shell.nav.administration')}</Box>
          {renderEntries(adminEntries)}
        </Box>
      )}
    </Box>
  )
}
