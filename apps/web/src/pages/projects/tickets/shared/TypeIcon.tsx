// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import type { TypeIconProps } from '@/pages/projects/tickets/shared/shared.types'
import {
  TYPE_COLOR_FALLBACK,
  TYPE_COLOR_VARIABLES,
  TYPE_ICON_FALLBACK,
  TYPE_ICON_PATHS,
} from '@/pages/projects/tickets/shared/tickets.constants'

/** Icône du type d'un ticket, dans la couleur du type ; le nom du type l'accompagne ou la nomme. */
export const TypeIcon = ({ type, showName = false }: TypeIconProps): ReactElement => {
  const icon: ReactElement = (
    <span
      className={classes['typeIcon']}
      style={{ color: TYPE_COLOR_VARIABLES[type.color] ?? TYPE_COLOR_FALLBACK }}
      role={showName ? undefined : 'img'}
      aria-label={showName ? undefined : type.name}
      aria-hidden={showName ? true : undefined}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <path d={TYPE_ICON_PATHS[type.icon] ?? TYPE_ICON_FALLBACK} />
      </svg>
    </span>
  )

  return showName ? (
    <span className={classes['typeLabel']}>
      {icon}
      {type.name}
    </span>
  ) : (
    icon
  )
}
