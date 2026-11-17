// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/pages/projects/settings/workflow/Workflow.module.css'
import {
  TYPE_ICON_PATHS,
  UNKNOWN_ICON_PATH,
} from '@/pages/projects/settings/workflow/workflow.constants'
import type { TypeChipProps } from '@/pages/projects/settings/workflow/workflow.types'

/** Pastille d'un type : l'icône du type sur sa couleur ; le nom de l'icône et de la couleur est écrit à côté. */
export const TypeChip = ({ icon, color }: TypeChipProps): ReactElement => {
  return (
    <span
      className={classes['chip']}
      data-color={color}
    >
      <svg
        className={classes['chipIcon']}
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <path d={TYPE_ICON_PATHS[icon] ?? UNKNOWN_ICON_PATH} />
      </svg>
    </span>
  )
}
