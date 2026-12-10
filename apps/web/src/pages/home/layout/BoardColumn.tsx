// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/home/Home.module.css'
import { COLUMN_DROP } from '@/pages/home/layout/dropTargets.utils'
import type { BoardColumnProps } from '@/pages/home/layout/layout.types'

/** Une colonne de l'accueil ; en mode « Personnaliser », un bloc déposé sous ses blocs va à sa fin. */
export const BoardColumn = ({ column, droppable, children }: BoardColumnProps): ReactElement => {
  const { setNodeRef } = useDroppable({ id: `${COLUMN_DROP}${column}`, disabled: !droppable })

  return (
    <Box
      ref={setNodeRef}
      className={classes['column']}
    >
      {children}
    </Box>
  )
}
