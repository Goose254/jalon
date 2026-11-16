// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box, Paper } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/cards/Cards.module.css'
import type { CardProps } from '@/components/ui/molecules/types/card.types'

/** Carte : en-tête (titre, phrase, action) puis contenu libre ; les lignes `CardRow` s'y empilent. */
export const Card = ({ title, description, action, children }: CardProps): ReactElement => {
  return (
    <Paper
      component="section"
      className={classes['card']}
    >
      {(title || action) && (
        <Box className={classes['head']}>
          <Box>
            {title && <h3 className={classes['title']}>{title}</h3>}
            {description && <p className={classes['description']}>{description}</p>}
          </Box>
          {action}
        </Box>
      )}
      {children}
    </Paper>
  )
}
