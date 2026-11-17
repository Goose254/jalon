// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/organisms/layouts/shell/Shell.module.css'
import type { NavItemProps } from '@/components/ui/organisms/types/layout.types'

/**
 * Entrée de navigation. Avec `to`, c'est un lien : react-router pose `aria-current="page"` sur l'entrée active.
 * Sans `to`, c'est un bouton réellement désactivé, avec l'étiquette « Bientôt ». Le fond et le jalon de
 * l'entrée active sont deux repères décoratifs de l'entrée : le fond apparaît en fondu, le jalon entre par la
 * gauche et ressort du même côté, selon `aria-current`.
 */
export const NavItem = ({ label, icon, to }: NavItemProps): ReactElement => {
  const { t } = useTranslation()

  if (to === undefined) {
    return (
      <Box
        component="button"
        type="button"
        disabled
        title={t('ui.soonTitle')}
        className={classes['navItem']}
      >
        <Icon name={icon} />
        {label}
        <span className={classes['soon']}>{t('ui.soon')}</span>
      </Box>
    )
  }

  return (
    <NavLink
      to={to}
      className={classes['navItem']}
    >
      <span
        className={classes['navPill']}
        aria-hidden="true"
      />
      <span
        className={classes['navMarker']}
        aria-hidden="true"
      />
      <Icon name={icon} />
      {label}
    </NavLink>
  )
}
