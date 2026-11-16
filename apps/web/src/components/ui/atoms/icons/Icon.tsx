// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { ICON_PATHS } from '@/components/ui/atoms/constants/icon.constants'
import classes from '@/components/ui/atoms/icons/Icon.module.css'
import type { IconProps } from '@/components/ui/atoms/types/icon.types'

/** Icône décorative : masquée aux lecteurs d'écran, le libellé voisin porte le sens. */
export const Icon = ({ name, className }: IconProps): ReactElement => {
  return (
    <svg
      className={className ? `${classes['icon']} ${className}` : classes['icon']}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  )
}
