// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/atoms/avatars/Avatars.module.css'
import { PRESET_DEFINITIONS } from '@/components/ui/atoms/constants/avatarPresets.constants'
import type { PresetAvatarProps, PresetShape } from '@/components/ui/atoms/types/avatar.types'

/** Image intégrée : un dessin SVG en ligne, aux couleurs de la palette du thème. Décoratif : le nom de la personne l'accompagne. */
export const PresetAvatar = ({ preset }: PresetAvatarProps): ReactElement => {
  const { ground, shapes } = PRESET_DEFINITIONS[preset]

  return (
    <svg
      className={classes['preset']}
      data-preset={preset}
      data-ground={ground}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        className={classes['ground']}
        width="64"
        height="64"
      />
      {shapes.map((shape: PresetShape, index: number): ReactElement => (
        <path
          key={index}
          className={classes[`tone${shape.tone}`]}
          d={shape.d}
          fillRule="evenodd"
          opacity={shape.opacity}
        />
      ))}
    </svg>
  )
}
