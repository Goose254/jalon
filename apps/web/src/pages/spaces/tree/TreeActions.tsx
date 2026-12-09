// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { IconButton } from '@/components/ui/atoms/buttons/IconButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/spaces/tree/Tree.module.css'
import type { TreeActionsProps } from '@/pages/spaces/tree/tree.types'

/** Les actions en tête de l'arbre : « Nouvelle page », « Nouveau dossier » et l'import de fichiers Markdown. */
export const TreeActions = ({ onNew, onImport }: TreeActionsProps): ReactElement => {
  const { t } = useTranslation('spaces')

  return (
    <Box className={classes['actions']}>
      <PrimaryButton
        size="sm"
        onClick={(): void => onNew('page')}
      >
        {t('tree.newPage')}
      </PrimaryButton>
      <SecondaryButton
        size="sm"
        onClick={(): void => onNew('folder')}
      >
        {t('tree.newFolder')}
      </SecondaryButton>
      <Box className={classes['actionIcon']}>
        <IconButton
          label={t('tree.importButton')}
          onClick={onImport}
        >
          <Icon name="download" />
        </IconButton>
      </Box>
    </Box>
  )
}
