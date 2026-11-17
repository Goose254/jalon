// -- Imports bibliothèques --
import type { ComponentPropsWithoutRef, Ref } from 'react'
import type { ButtonProps } from '@mantine/core'

/** Tailles des boutons : 44 px par défaut, 36 px en petit */
export type UiButtonSize = 'sm' | 'md'

/** Propriétés des boutons du projet : celles de Mantine hors variante et taille, que chaque bouton impose */
export type UiButtonProps = Omit<ButtonProps, 'variant' | 'size'> &
  Omit<ComponentPropsWithoutRef<'button'>, keyof ButtonProps> & {
    /** Taille du bouton */
    size?: UiButtonSize
    /** Référence au bouton natif, pour lui rendre le focus */
    ref?: Ref<HTMLButtonElement>
  }

/** Propriétés du bouton de danger */
export type DangerButtonProps = UiButtonProps & {
  /** Détermine si le bouton est plein (confirmation) plutôt que cerné (déclenchement) */
  solid?: boolean
}
