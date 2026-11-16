// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Badge } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/atoms/feedback/Feedback.module.css'
import type { StatusBadgeProps } from '@/components/ui/atoms/types/feedback.types'

/** Pastille de statut : le ton porte le sens (actif, invité, désactivé, succès, échec). */
export const StatusBadge = ({ tone, children }: StatusBadgeProps): ReactElement => {
  return (
    <Badge
      data-tone={tone}
      className={classes['badge']}
    >
      {children}
    </Badge>
  )
}
