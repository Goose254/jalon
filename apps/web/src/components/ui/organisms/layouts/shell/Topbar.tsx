// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { Breadcrumb } from '@/components/ui/organisms/layouts/shell/Breadcrumb'
import classes from '@/components/ui/organisms/layouts/shell/Shell.module.css'
import { UserMenu } from '@/components/ui/organisms/layouts/shell/UserMenu'
import type { TopbarProps } from '@/components/ui/organisms/types/shell.types'

/** Barre du haut : recherche et notifications (désactivées), fil d'Ariane, menu de la personne connectée. */
export const Topbar = ({ crumbs, userName, userEmail, onSignOut }: TopbarProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <Box
      component="header"
      className={classes['topbar']}
    >
      <Box
        className={classes['search']}
        title={t('ui.soonTitle')}
      >
        <TextField
          size="sm"
          disabled
          leftSection={<Icon name="search" />}
          placeholder={t('shell.topbar.search')}
          aria-label={t('shell.topbar.searchLabel')}
        />
      </Box>
      <Breadcrumb items={crumbs} />
      <Box className={classes['grow']} />
      <Box
        component="button"
        type="button"
        disabled
        className={classes['iconButton']}
        aria-label={t('shell.topbar.notifications')}
        title={t('shell.topbar.notifications')}
      >
        <Icon name="bell" />
      </Box>
      <UserMenu
        name={userName}
        email={userEmail}
        onSignOut={onSignOut}
      />
    </Box>
  )
}
