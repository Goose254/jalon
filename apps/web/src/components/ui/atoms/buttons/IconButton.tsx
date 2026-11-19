// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/atoms/buttons/Buttons.module.css'
import type { IconButtonProps } from '@/components/ui/atoms/types/button.types'

/** Bouton d'outil carré avec une icône : une action, ou une bascule quand `pressed` est donné. */
export const IconButton = ({
  label,
  children,
  onClick,
  pressed,
  filled = false,
  disabled = false,
}: IconButtonProps): ReactElement => {
  return (
    <button
      type="button"
      className={classes['iconButton']}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      data-filled={filled ? '' : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
