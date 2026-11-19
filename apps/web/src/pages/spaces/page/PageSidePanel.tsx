// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { IconButton } from '@/components/ui/atoms/buttons/IconButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/spaces/page/Page.module.css'
import { PageSections } from '@/pages/spaces/page/PageSections'
import type { PageSidePanelProps } from '@/pages/spaces/page/page.types'

/** Panneau à droite de la page : commentaires, pièces jointes, historique, liens et mentions, à côté du texte et non dessous. */
export const PageSidePanel = ({
  space,
  page,
  access,
  onRestored,
  onClose,
}: PageSidePanelProps): ReactElement => {
  const { t } = useTranslation('spaces')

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
      <Box className={classes['sidePanelBody']}>
        <PageSections
          space={space}
          page={page}
          access={access}
          onRestored={onRestored}
        />
      </Box>
    </aside>
  )
}
