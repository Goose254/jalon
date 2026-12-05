// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SidePanel } from '@/components/ui/organisms/overlays/SidePanel'
import classes from '@/pages/projects/board/Board.module.css'
import type { BoardFiltersSheetProps } from '@/pages/projects/board/board.types'

/**
 * Sur un téléphone, les filtres du tableau passent derrière un bouton « Filtres » qui compte les filtres actifs et
 * ouvre un panneau plein écran ; à la fermeture, le focus revient sur le bouton.
 */
export const BoardFiltersSheet = ({ count, children }: BoardFiltersSheetProps): ReactElement => {
  const { t } = useTranslation('planning')
  const [opened, setOpened] = useState<boolean>(false)

  return (
    <>
      <DefaultButton
        leftSection={<Icon name="audit" />}
        onClick={(): void => setOpened(true)}
      >
        {count === 0 ? t('board.filters.open') : t('board.filters.openCount', { count })}
      </DefaultButton>
      <SidePanel
        opened={opened}
        onClose={(): void => setOpened(false)}
        title={t('board.filters.label')}
      >
        <Box className={classes['sheetFields']}>{children}</Box>
      </SidePanel>
    </>
  )
}
