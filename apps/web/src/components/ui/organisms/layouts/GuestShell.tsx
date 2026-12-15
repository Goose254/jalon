// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Logo } from '@/components/ui/atoms/brand/Logo'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import classes from '@/components/ui/organisms/layouts/GuestShell.module.css'
import type { GuestShellProps } from '@/components/ui/organisms/types/layout.types'
import { ROUTES } from '@/router/constants'

/**
 * Coque de l'espace invité, distincte de celle des membres : la marque, « Partagé avec vous », « Mon compte », le nom
 * de l'invité et la déconnexion. Aucune recherche, aucune notification, aucune entrée vers l'espace des membres.
 */
export const GuestShell = ({ name, onSignOut, children }: GuestShellProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <Box className={classes['shell']}>
      <Box
        component="header"
        className={classes['bar']}
      >
        <Logo
          markSize={24}
          wordSize={20}
        />
        <Box
          component="nav"
          aria-label={t('guestShell.nav')}
          className={classes['nav']}
        >
          <NavLink
            end
            to={ROUTES.guestHome}
            className={classes['link']}
          >
            {t('guestShell.items')}
          </NavLink>
          <NavLink
            to={ROUTES.guestAccount}
            className={classes['link']}
          >
            {t('guestShell.account')}
          </NavLink>
        </Box>
        <Box className={classes['who']}>
          <span className={classes['name']}>{name}</span>
          <StatusBadge tone="outline">{t('guestShell.badge')}</StatusBadge>
          <DefaultButton
            size="sm"
            onClick={onSignOut}
          >
            {t('guestShell.signOut')}
          </DefaultButton>
        </Box>
      </Box>
      <Box
        component="main"
        className={classes['main']}
      >
        {children}
      </Box>
    </Box>
  )
}
