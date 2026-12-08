// -- Imports bibliothèques --
import { useRef, useState, type FocusEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { EpicColor } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/pickers/ToneSwatches.module.css'
import type { ToneSwatchesProps } from '@/components/ui/molecules/types/picker.types'

/**
 * Grille des pastilles d'une palette nommée, précédées du choix « sans couleur ». Un seul arrêt de tabulation ; les
 * flèches, Début et Fin déplacent le focus sans choisir, d'une ligne à la suivante, Espace ou Entrée choisit : chaque
 * choix peut être une écriture. Chaque pastille porte le nom français de sa couleur ; le choix se voit par l'anneau, pas
 * par la seule teinte.
 */
export const ToneSwatches = <Color extends EpicColor>({
  label,
  noneLabel,
  colors,
  value,
  onChange,
  disabled = false,
}: ToneSwatchesProps<Color>): ReactElement => {
  const { t } = useTranslation()
  const group = useRef<HTMLDivElement>(null)
  const choices: readonly (Color | null)[] = [null, ...colors]
  const checked: number = Math.max(0, choices.indexOf(value))
  const [focusable, setFocusable] = useState<number | null>(null)
  const stop: number = focusable ?? checked

  const focusAt = (index: number): void => {
    const next: number = (index + choices.length) % choices.length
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
      focusAt(choices.length - 1)
    }
  }

  return (
    <Box
      ref={group}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={classes['swatches']}
      onBlur={(event: FocusEvent<HTMLDivElement>): void => {
        // Le focus qui quitte la grille rend l'arrêt de tabulation à la pastille choisie.
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setFocusable(null)
        }
      }}
    >
      {choices.map((color: Color | null, index: number): ReactElement => {
        const tone: EpicColor | null = color
        const name: string = tone === null ? noneLabel : t(`ui.toneColors.${tone}`)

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
