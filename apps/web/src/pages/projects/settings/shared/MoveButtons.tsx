// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import type { MoveButtonsProps } from '@/pages/projects/settings/shared/shared.types'

/** Monter et descendre une ligne : le réordonnancement se fait au clavier, sans glisser-déposer. */
export const MoveButtons = ({ name, first, last, onMove }: MoveButtonsProps): ReactElement => {
  const { t } = useTranslation('projectSettings')

  return (
    <Box className={classes['move']}>
      <DefaultButton
        size="sm"
        aria-label={t('common.moveUp', { name })}
        disabled={first}
        className={classes['moveUp']}
        onClick={(): void => onMove(-1)}
      >
        <Icon name="chevD" />
      </DefaultButton>
      <DefaultButton
        size="sm"
        aria-label={t('common.moveDown', { name })}
        disabled={last}
        onClick={(): void => onMove(1)}
      >
        <Icon name="chevD" />
      </DefaultButton>
    </Box>
  )
}
