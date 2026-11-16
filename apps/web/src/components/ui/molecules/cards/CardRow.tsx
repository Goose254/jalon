// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/cards/Cards.module.css'
import type { CardRowProps } from '@/components/ui/molecules/types/card.types'

/** Ligne de carte séparée par un filet : icône et libellé à gauche, action à droite. */
export const CardRow = ({ icon, label, sublabel, action }: CardRowProps): ReactElement => {
  return (
    <Box className={classes['row']}>
      <Box className={classes['rowLabel']}>
        {icon && (
          <span className={classes['rowIcon']}>
            <Icon name={icon} />
          </span>
        )}
        <Box>
          <Box>{label}</Box>
          {sublabel && <Box className={classes['rowSub']}>{sublabel}</Box>}
        </Box>
      </Box>
      {action}
    </Box>
  )
}
