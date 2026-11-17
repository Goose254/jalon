// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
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

/**
 * Navigation latérale : « Espace de travail » en haut, « Administration » épinglée en bas. Chaque entrée
 * d'administration suit sa permission d'instance ; le groupe n'existe que si une entrée au moins est visible.
 * Le fond et le jalon de l'entrée active appartiennent à chaque entrée (voir `NavItem`) : rien ne traverse la liste.
 */
export const Sidebar = (): ReactElement => {
  const { t } = useTranslation()
  const { hasInstancePermission } = usePermissions()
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

  return (
    <Box
      component="nav"
      aria-label={t('shell.nav.label')}
      className={classes['nav']}
    >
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
