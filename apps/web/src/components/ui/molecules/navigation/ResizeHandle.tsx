// -- Imports bibliothèques --
import { useRef, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/navigation/Navigation.module.css'
import type { ResizeHandleProps } from '@/components/ui/molecules/types/navigation.types'

/** Pas du redimensionnement aux flèches, en pixels. */
const STEP: number = 16

/**
 * Poignée de redimensionnement vertical d'un panneau à sa gauche : à la souris, aux flèches (Début et Fin vont aux
 * bornes) et un double clic ou Entrée rend la largeur de départ. La valeur suit le pointeur depuis son point de départ.
 */
export const ResizeHandle = ({
  value,
  min,
  max,
  label,
  onChange,
  onReset,
}: ResizeHandleProps): ReactElement => {
  const origin = useRef<{ x: number; value: number } | null>(null)

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    const target: number | undefined = {
      ArrowLeft: value - STEP,
      ArrowRight: value + STEP,
      Home: min,
      End: max,
    }[event.key]
    if (target !== undefined) {
      event.preventDefault()
      onChange(target)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      onReset()
    }
  }

  return (
    <Box
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      className={classes['resizeHandle']}
      onPointerDown={(event: PointerEvent<HTMLElement>): void => {
        event.currentTarget.setPointerCapture(event.pointerId)
        origin.current = { x: event.clientX, value }
      }}
      onPointerMove={(event: PointerEvent<HTMLElement>): void => {
        if (origin.current !== null) {
          onChange(origin.current.value + event.clientX - origin.current.x)
        }
      }}
      onPointerUp={(): void => {
        origin.current = null
      }}
      onPointerCancel={(): void => {
        origin.current = null
      }}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  )
}
