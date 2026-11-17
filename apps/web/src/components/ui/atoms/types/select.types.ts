// -- Imports bibliothèques --
import type { NativeSelectProps } from '@mantine/core'

/** Option d'une liste de choix */
export type SelectOption = {
  /** Valeur envoyée */
  value: string
  /** Texte affiché */
  label: string
  /** Détermine si le choix est proposé mais non sélectionnable */
  disabled?: boolean
}

/** Propriétés d'une liste de choix native */
export type SelectFieldProps = Omit<
  NativeSelectProps,
  'size' | 'variant' | 'inputWrapperOrder' | 'data'
> & {
  /** Choix proposés, dans l'ordre */
  options: readonly SelectOption[]
  /** Aide affichée sous le champ */
  hint?: string
}
