// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Logo } from '@/components/ui/atoms/brand/Logo'
import { MarkerPath } from '@/components/ui/atoms/brand/MarkerPath'
import { LanguageSwitch } from '@/components/ui/molecules/navigation/LanguageSwitch'
import classes from '@/components/ui/organisms/layouts/AuthLayout.module.css'
import type { AuthLayoutProps } from '@/components/ui/organisms/types/layout.types'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { MOTION_CLASS } from '@/theme/motion'

/**
 * Mise en page des écrans publics : panneau d'identité marine (logo, accroche, chemin de repères ou
 * ligne de progression) et panneau de formulaire, avec le choix de la langue en haut. Le pied de page rappelle que
 * l'accès se fait sur invitation.
 */
export const AuthLayout = ({
  title,
  lead,
  headline,
  tagline,
  aside,
  plant = false,
  children,
}: AuthLayoutProps): ReactElement => {
  const { t } = useTranslation()
  useDocumentTitle(title)

  return (
    <Box className={classes['auth']}>
      <Box
        component="aside"
        className={classes['side']}
      >
        <Box className={MOTION_CLASS.fade}>
          <Logo
            markSize={40}
            wordSize={34}
            tone="onDark"
            plant={plant}
          />
        </Box>
        <p
          className={
            aside ? `${classes['headline']} ${classes['headlineCompact']}` : classes['headline']
          }
        >
          {headline}
        </p>
        {aside ?? (
          <>
            {tagline && <p className={classes['tagline']}>{tagline}</p>}
            <MarkerPath
              width={480}
              height={520}
              scale={0.2}
              horizon
              tone="onDark"
              className={classes['art']}
            />
          </>
        )}
      </Box>
      <Box
        component="main"
        className={classes['formPanel']}
      >
        <Box className={classes['language']}>
          <LanguageSwitch />
        </Box>
        <Box className={`${classes['inner']} ${MOTION_CLASS.rise}`}>
          <h1 className={classes['title']}>{title}</h1>
          {lead && <p className={classes['lead']}>{lead}</p>}
          {children}
        </Box>
        <p className={classes['footer']}>{t('authLayout.footer')}</p>
      </Box>
    </Box>
  )
}
