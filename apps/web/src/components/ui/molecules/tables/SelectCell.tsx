// -- Imports bibliothèques --
import { useEffect, useRef, type MouseEvent, type ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/molecules/tables/Table.module.css'
import type { SelectCellProps } from '@/components/ui/molecules/types/table.types'

/**
 * Case à cocher d'une ligne de tableau (ou de son en-tête). Le clic n'ouvre pas la ligne et porte l'état de Maj : la
 * plage se choisit à la souris comme au clavier (Maj + Espace). Une case « partielle » se montre indéterminée.
 */
export const SelectCell = ({
  label,
  checked,
  indeterminate = false,
  onToggle,
}: SelectCellProps): ReactElement => {
  const box = useRef<HTMLInputElement>(null)
  useEffect((): void => {
    if (box.current !== null) {
      box.current.indeterminate = indeterminate && !checked
    }
  }, [indeterminate, checked])

  return (
    <input
      ref={box}
      className={classes['select']}
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(): void => undefined}
      onClick={(event: MouseEvent<HTMLInputElement>): void => {
        event.stopPropagation()
        onToggle(event.shiftKey)
      }}
    />
  )
}
