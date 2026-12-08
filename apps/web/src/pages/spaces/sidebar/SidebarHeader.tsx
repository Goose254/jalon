// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import type { SidebarHeaderProps } from '@/pages/spaces/sidebar/sidebar.types'
import classes from '@/pages/spaces/tree/Tree.module.css'
import { projectHomePath, ROUTES } from '@/router/constants'

/** En-tête de la section : le nom de l'espace (lien vers sa racine), la liste des espaces et le projet ou les réglages. */
export const SidebarHeader = ({ space, frame }: SidebarHeaderProps): ReactElement => {
  const { t } = useTranslation('spaces')

  return (
    <Box className={classes['head']}>
      <Link
        to={frame.rootPath}
        className={classes['spaceName']}
        title={space.name}
      >
        {space.name}
      </Link>
      <Box className={classes['headLinks']}>
        <Link
          to={ROUTES.spaces}
          className={classes['headLink']}
        >
          {t('sidebar.allSpaces')}
        </Link>
        {space.projectId !== null && (
          <Link
            to={projectHomePath(space.projectId)}
            className={classes['headLink']}
          >
            {t('sidebar.project')}
          </Link>
        )}
        {frame.settingsPath !== null && (
          <Link
            to={frame.settingsPath}
            className={classes['headLink']}
          >
            {t('tree.settings')}
          </Link>
        )}
      </Box>
    </Box>
  )
}
