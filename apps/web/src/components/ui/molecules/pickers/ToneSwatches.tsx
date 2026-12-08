// -- Imports bibliothèques --
import { useRef, useState, type FocusEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { TONE_COLORS, type ToneColor } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/pickers/ToneSwatches.module.css'
import type { ToneSwatchesProps } from '@/components/ui/molecules/types/picker.types'

/** Le choix sans couleur, puis la palette commune, dans l'ordre affiché. */
const CHOICES: readonly (ToneColor | null)[] = [null, ...TONE_COLORS]

/**
 * Rangée de pastilles de la palette commune, avec un choix « sans couleur ». Un seul arrêt de tabulation ; les flèches,
 * Début et Fin déplacent le focus sans choisir, Espace ou Entrée choisit : chaque choix peut être une écriture. Chaque
 * pastille porte le nom français de sa couleur ; le choix se voit par l'anneau, pas par la seule teinte.
 */
export const ToneSwatches = ({
  label,
  noneLabel,
  value,
  onChange,
  disabled = false,
  compact = false,
}: ToneSwatchesProps): ReactElement => {
  const { t } = useTranslation()
  const group = useRef<HTMLDivElement>(null)
  const checked: number = Math.max(0, CHOICES.indexOf(value))
  const [focusable, setFocusable] = useState<number | null>(null)
  const stop: number = focusable ?? checked

  const focusAt = (index: number): void => {
    const next: number = (index + CHOICES.length) % CHOICES.length
    setFocusable(next)
    group.current?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus()
  }

  const onKey = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const delta: number | undefined = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1,
    }[event.key]
    if (delta !== undefined) {
      event.preventDefault()
      focusAt(index + delta)
    } else if (event.key === 'Home') {
      event.preventDefault()
      focusAt(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      focusAt(CHOICES.length - 1)
    }
  }

  return (
    <Box
      ref={group}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={classes['swatches']}
      data-compact={compact || undefined}
      onBlur={(event: FocusEvent<HTMLDivElement>): void => {
        // Le focus qui quitte la rangée rend l'arrêt de tabulation à la pastille choisie.
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setFocusable(null)
        }
      }}
    >
      {CHOICES.map((color: ToneColor | null, index: number): ReactElement => {
        const name: string = color === null ? noneLabel : t(`ui.toneColors.${color}`)

        return (
          <button
            key={color ?? 'none'}
            type="button"
            role="radio"
            aria-checked={value === color}
            aria-label={name}
            title={name}
            tabIndex={index === stop ? 0 : -1}
            disabled={disabled}
            className={classes['swatch']}
            data-tone={color ?? 'none'}
            onClick={(): void => onChange(color)}
            onKeyDown={(event: KeyboardEvent<HTMLButtonElement>): void => onKey(event, index)}
          />
        )
      })}
    </Box>
  )
}
