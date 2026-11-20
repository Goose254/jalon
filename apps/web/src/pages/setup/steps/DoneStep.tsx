// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/setup/Setup.module.css'
import { ROUTES } from '@/router/constants'

/** Où continuer : inviter, créer un projet, la connexion unique, GitLab, les sauvegardes. */
const DESTINATIONS: readonly {
  key: 'invite' | 'project' | 'sso' | 'gitlab'
  to: string
}[] = [
  { key: 'invite', to: ROUTES.adminUsers },
  { key: 'project', to: ROUTES.projects },
  { key: 'sso', to: ROUTES.adminSettings },
  { key: 'gitlab', to: ROUTES.adminIntegrations },
]

/** Dernière page : l'instance est prête, avec les liens pour la suite. */
export const DoneStep = (): ReactElement => {
  const { t } = useTranslation('settings')

  return (
    <ul className={classes['next']}>
      {DESTINATIONS.map(({ key, to }: (typeof DESTINATIONS)[number]): ReactElement => (
        <li
          key={key}
          className={classes['nextItem']}
        >
          <Box>
            <p className={classes['nextTitle']}>{t(`setup.done.${key}Title`)}</p>
            <p className={classes['nextText']}>{t(`setup.done.${key}Text`)}</p>
          </Box>
          <Link
            className={classes['nextLink']}
            to={to}
          >
            {t('setup.done.open')}
          </Link>
        </li>
      ))}
      <li className={classes['nextItem']}>
        <Box>
          <p className={classes['nextTitle']}>{t('setup.done.backupsTitle')}</p>
          <p className={classes['nextText']}>{t('setup.done.backupsText')}</p>
        </Box>
      </li>
    </ul>
  )
}
