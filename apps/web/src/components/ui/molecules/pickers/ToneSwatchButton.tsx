// -- Imports bibliothèques --
import { useRef, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { EpicColor } from '@jalon/shared'
import { Popover } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/pickers/ToneSwatchButton.module.css'
import { ToneSwatches } from '@/components/ui/molecules/pickers/ToneSwatches'
import type { ToneSwatchButtonProps } from '@/components/ui/molecules/types/picker.types'

/**
 * Petit bouton rond qui montre la couleur courante, ou un cercle vide sans couleur, et ouvre la grille des pastilles
 * dans une fenêtre. Un choix ferme la fenêtre et rend le focus au bouton ; Échap ferme sans rien changer.
 */
export const ToneSwatchButton = <Color extends EpicColor>({
  buttonLabel,
  label,
  noneLabel,
  colors,
  value,
  onChange,
  disabled = false,
}: ToneSwatchButtonProps<Color>): ReactElement => {
  const { t } = useTranslation()
  const [opened, setOpened] = useState<boolean>(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const tone: EpicColor | null = value
  const current: string = tone === null ? noneLabel : t(`ui.toneColors.${tone}`)

  return (
    <Popover
      opened={opened && !disabled}
      onChange={setOpened}
      position="bottom-start"
      offset={6}
      trapFocus
      returnFocus
      transitionProps={{ duration: 0 }}
      classNames={{ dropdown: classes['dropdown'] }}
    >
      <Popover.Target>
        <button
          ref={trigger}
          type="button"
          className={classes['trigger']}
          aria-label={buttonLabel}
          aria-haspopup="dialog"
          aria-expanded={opened}
          title={current}
          disabled={disabled}
          onClick={(): void => setOpened((open: boolean): boolean => !open)}
        >
          <span
            className={classes['dot']}
            data-tone={value ?? 'none'}
          />
        </button>
      </Popover.Target>
      <Popover.Dropdown aria-label={label}>
        <ToneSwatches
          label={label}
          noneLabel={noneLabel}
          colors={colors}
          value={value}
          disabled={disabled}
          onChange={(color: Color | null): void => {
            setOpened(false)
            trigger.current?.focus()
            onChange(color)
          }}
        />
      </Popover.Dropdown>
    </Popover>
  )
}
