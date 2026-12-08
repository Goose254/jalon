// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Badge } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/atoms/feedback/Feedback.module.css'
import type { EpicBadgeProps } from '@/components/ui/atoms/types/feedback.types'

/**
 * Pastille d'un epic : teintée par la couleur de l'epic, ou cernée sans fond quand il n'en a pas. Le nom reste
 * toujours écrit ; la pastille se rogne d'une ellipse quand son conteneur la borne.
 */
export const EpicBadge = ({ color, title, children }: EpicBadgeProps): ReactElement => {
  return (
    <Badge
      data-epic=""
      data-tone={color === null ? 'outline' : undefined}
      data-epic-color={color ?? undefined}
      className={classes['badge']}
      title={title}
    >
      {children}
    </Badge>
  )
}
