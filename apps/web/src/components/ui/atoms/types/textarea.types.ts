// -- Imports bibliothèques --
import type { TextareaProps } from '@mantine/core'

/** Propriétés d'une zone de texte multiligne */
export type TextAreaFieldProps = Omit<TextareaProps, 'size' | 'variant' | 'inputWrapperOrder'> & {
  /** Aide affichée sous le champ */
  hint?: string
}
