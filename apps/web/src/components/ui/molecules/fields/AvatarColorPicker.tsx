// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/fields/AvatarColorPicker.module.css'
import type {
  AvatarColorOption,
  AvatarColorPickerProps,
} from '@/components/ui/molecules/types/picker.types'

/**
 * Choix de la couleur d'avatar : un groupe de boutons radio dont chaque pastille montre les initiales dans la couleur
 * proposée. Le nom de la couleur est celui de la palette du thème, lu par les lecteurs d'écran.
 */
export const AvatarColorPicker = ({
  legend,
  initials,
  options,
  value,
  onChange,
  disabled = false,
}: AvatarColorPickerProps): ReactElement => {
  return (
    <fieldset
      className={classes['group']}
      disabled={disabled}
    >
      <legend className={classes['legend']}>{legend}</legend>
      <Box className={classes['options']}>
        {options.map((option: AvatarColorOption): ReactElement => (
          <label
            key={option.value}
            className={classes['option']}
          >
            <input
              className={classes['input']}
              type="radio"
              name="avatar-color"
              value={option.value}
              checked={value === option.value}
              onChange={(): void => onChange(option.value)}
            />
            <span
              className={classes['swatch']}
              data-avatar-color={option.value}
              aria-hidden="true"
            >
              {initials}
            </span>
            <span className="jl-sr-only">{option.label}</span>
          </label>
        ))}
      </Box>
    </fieldset>
  )
}
