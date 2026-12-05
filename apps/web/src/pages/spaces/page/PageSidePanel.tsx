// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'

// -- Imports internes --
import { IconButton } from '@/components/ui/atoms/buttons/IconButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SidePanel } from '@/components/ui/organisms/overlays/SidePanel'
import classes from '@/pages/spaces/page/Page.module.css'
import { PageSections } from '@/pages/spaces/page/PageSections'
import type { PageSidePanelProps } from '@/pages/spaces/page/page.types'
import { DRAWER_QUERY } from '@/theme/breakpoints'

/**
 * Panneau à droite de la page : commentaires, pièces jointes, historique, liens et mentions, à côté du texte et non
 * dessous. Quand la navigation passe en tiroir, il devient le panneau latéral commun : au-dessus de toute l'interface,
 * plein écran sur un téléphone, focus piégé, Échap le ferme.
 */
export const PageSidePanel = ({
  opened,
  space,
  page,
  access,
  onRestored,
  onClose,
}: PageSidePanelProps): ReactElement | null => {
  const { t } = useTranslation('spaces')
  const drawer: boolean =
    useMediaQuery(DRAWER_QUERY, undefined, { getInitialValueInEffect: false }) === true
  const sections: ReactElement = (
    <PageSections
      space={space}
      page={page}
      access={access}
      onRestored={onRestored}
    />
  )

  if (drawer) {
    return (
      <SidePanel
        opened={opened}
        onClose={onClose}
        title={t('panel.title')}
      >
        <Box className={classes['sheetBody']}>{sections}</Box>
      </SidePanel>
    )
  }
  if (!opened) {
    return null
  }

  return (
    <aside
      className={classes['sidePanel']}
      aria-label={t('panel.label')}
    >
      <Box className={classes['sidePanelHead']}>
        <h2 className={classes['sidePanelTitle']}>{t('panel.title')}</h2>
        <IconButton
          label={t('panel.close')}
          onClick={onClose}
        >
          <Icon name="x" />
        </IconButton>
      </Box>
      <Box className={classes['sidePanelBody']}>{sections}</Box>
    </aside>
  )
}
