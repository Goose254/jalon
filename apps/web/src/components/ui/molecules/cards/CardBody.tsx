// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/cards/Cards.module.css'
import type { CardBodyProps } from '@/components/ui/molecules/types/card.types'

/** Zone de contenu d'une carte, avec ses marges. */
export const CardBody = ({ children }: CardBodyProps): ReactElement => {
  return <Box className={classes['body']}>{children}</Box>
}
