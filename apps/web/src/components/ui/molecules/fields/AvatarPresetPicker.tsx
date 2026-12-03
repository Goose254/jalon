// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PresetAvatar } from '@/components/ui/atoms/avatars/PresetAvatar'
import classes from '@/components/ui/molecules/fields/AvatarPresetPicker.module.css'
import type {
  AvatarPresetOption,
  AvatarPresetPickerProps,
} from '@/components/ui/molecules/types/picker.types'

/**
 * Choix de l'image intégrée : un groupe de boutons radio dont chaque pastille montre le dessin. Le nom de l'image est
 * lu par les lecteurs d'écran ; le bouton radio reste dans l'ordre de tabulation, sous la pastille.
 */
export const AvatarPresetPicker = ({
  legend,
  options,
  value,
  onChange,
  disabled = false,
}: AvatarPresetPickerProps): ReactElement => {
  return (
    <fieldset
      className={classes['group']}
      disabled={disabled}
    >
      <legend className={classes['legend']}>{legend}</legend>
      <Box className={classes['options']}>
        {options.map((option: AvatarPresetOption): ReactElement => (
          <label
            key={option.value}
            className={classes['option']}
          >
            <input
              className={classes['input']}
              type="radio"
              name="avatar-preset"
              value={option.value}
              checked={value === option.value}
              onChange={(): void => onChange(option.value)}
            />
            <span className={classes['swatch']}>
              <PresetAvatar preset={option.value} />
            </span>
            <span className="jl-sr-only">{option.label}</span>
          </label>
        ))}
      </Box>
    </fieldset>
  )
}
