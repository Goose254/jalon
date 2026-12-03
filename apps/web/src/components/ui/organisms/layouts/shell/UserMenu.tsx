// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box, Menu, useMantineColorScheme } from '@mantine/core'

// -- Imports internes --
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { THEME_CHOICES } from '@/components/ui/organisms/layouts/constants/shell.constants'
import classes from '@/components/ui/organisms/layouts/shell/Shell.module.css'
import type { ThemeChoice, UserMenuProps } from '@/components/ui/organisms/types/layout.types'
import { useUpdateDisplayPreferences } from '@/hooks/account/useProfileMutations'
import { ROUTES } from '@/router/constants'

// Mantine fixe le rôle menuitem ; un choix exclusif se déclare menuitemradio.
const asMenuItemRadio = (node: HTMLElement | null): void => {
  node?.setAttribute('role', 'menuitemradio')
}

/**
 * Menu de la personne connectée : identité, profil, sécurité, choix du thème, déconnexion. Le choix du thème
 * (clair, sombre, système) est mémorisé par le thème Mantine sur ce navigateur et enregistré sur le compte.
 */
export const UserMenu = ({ name, email, id, avatar, onSignOut }: UserMenuProps): ReactElement => {
  const { t } = useTranslation()
  const { colorScheme, setColorScheme } = useMantineColorScheme()
  const saveTheme = useUpdateDisplayPreferences()

  // Le choix vaut tout de suite sur ce navigateur et suit la personne sur les autres : un échec d'enregistrement ne le défait pas.
  const chooseTheme = (choice: ThemeChoice): void => {
    setColorScheme(choice.value)
    saveTheme.mutate({ theme: choice.value })
  }

  return (
    <Menu
      position="bottom-end"
      offset={6}
      width="var(--jl-menu-w)"
      transitionProps={{ duration: 0 }}
      classNames={{
        dropdown: classes['dropdown'],
        item: classes['menuItem'],
        label: classes['menuLabel'],
        divider: classes['menuDivider'],
      }}
    >
      <Menu.Target>
        <Box
          component="button"
          type="button"
          className={classes['userButton']}
          aria-label={name}
        >
          <UserAvatar person={{ id, displayName: name, avatar }} />
          <span className={classes['userName']}>{name}</span>
          <Icon name="chevD" />
        </Box>
      </Menu.Target>
      <Menu.Dropdown>
        <Box className={classes['who']}>
          <b className={classes['whoName']}>{name}</b>
          <span className={classes['whoEmail']}>{email}</span>
        </Box>
        <Menu.Item
          component={Link}
          to={ROUTES.accountProfile}
          leftSection={<Icon name="user" />}
        >
          {t('shell.userMenu.profile')}
        </Menu.Item>
        <Menu.Item
          component={Link}
          to={ROUTES.accountSecurity}
          leftSection={<Icon name="lock" />}
        >
          {t('shell.userMenu.security')}
        </Menu.Item>
        <Menu.Divider />
        <Menu.Label>{t('shell.userMenu.theme')}</Menu.Label>
        {THEME_CHOICES.map((choice: ThemeChoice): ReactElement => (
          <Menu.Item
            key={choice.value}
            ref={asMenuItemRadio}
            aria-checked={colorScheme === choice.value}
            closeMenuOnClick={false}
            leftSection={<Icon name={choice.icon} />}
            rightSection={
              colorScheme === choice.value ? (
                <span className={classes['menuCheck']}>
                  <Icon name="check" />
                </span>
              ) : undefined
            }
            onClick={(): void => chooseTheme(choice)}
          >
            {t(choice.labelKey)}
          </Menu.Item>
        ))}
        <Menu.Divider />
        <Menu.Item
          leftSection={<Icon name="logout" />}
          onClick={onSignOut}
        >
          {t('shell.userMenu.signOut')}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )
}
