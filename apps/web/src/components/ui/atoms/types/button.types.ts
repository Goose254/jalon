// -- Imports bibliothèques --
import type { ComponentPropsWithoutRef, ReactNode, Ref } from 'react'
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

/** Propriétés du bouton d'outil, carré et sans texte */
export type IconButtonProps = {
  /** Nom du bouton, lu par les lecteurs d'écran et montré en info-bulle */
  label: string
  /** Info-bulle qui dit ce que le clic fera, quand elle diffère du nom (une bascule garde le même nom) */
  hint?: string
  /** Icône du bouton */
  children: ReactNode
  /** Appelé au clic */
  onClick: () => void
  /** État d'un bouton à bascule ; absent, le bouton n'est pas une bascule */
  pressed?: boolean
  /** Détermine si l'icône se remplit quand la bascule est enfoncée (une étoile de favori) */
  filled?: boolean
  /** Détermine si le bouton est désactivé */
  disabled?: boolean
}
