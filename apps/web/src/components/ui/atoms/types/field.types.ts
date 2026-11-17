// -- Imports bibliothèques --
import type { PasswordInputProps, TextInputProps } from '@mantine/core'

/** Tailles des champs : 46 px par défaut, 40 px en barre d'outils */
export type FieldSize = 'md' | 'sm'

/** Propriétés d'un champ de texte */
export type TextFieldProps = Omit<TextInputProps, 'size' | 'variant' | 'inputWrapperOrder'> & {
  /** Taille du champ */
  size?: FieldSize
  /** Aide affichée sous le champ */
  hint?: string
  /** Détermine si la saisie est en police à chasse fixe (codes, clés) */
  mono?: boolean
}

/** Propriétés d'un champ de mot de passe */
export type PasswordFieldProps = Omit<
  PasswordInputProps,
  'size' | 'variant' | 'inputWrapperOrder'
> & {
  /** Aide affichée sous le champ */
  hint?: string
}

/** Propriétés du champ de code à usage unique */
export type CodeFieldProps = {
  /** Valeur saisie */
  value: string
  /** Appelé à chaque saisie avec la valeur complète */
  onChange: (value: string) => void
  /** Appelé quand les six chiffres sont saisis */
  onComplete?: (value: string) => void
  /** Libellé du groupe de cases, lu par les lecteurs d'écran */
  label: string
  /** Détermine si le code est refusé */
  error?: boolean
  /** Détermine si la saisie est désactivée */
  disabled?: boolean
  /** Détermine si la première case reçoit le focus à l'affichage */
  autoFocus?: boolean
}

/** Propriétés d'une case à cocher */
export type CheckFieldProps = {
  /** Texte de la case */
  label: string
  /** Détermine si la case est cochée */
  checked: boolean
  /** Appelé avec le nouvel état */
  onChange: (checked: boolean) => void
  /** Précision sous le texte de la case */
  hint?: string
  /** Détermine si la case est figée */
  disabled?: boolean
}

/** Propriétés d'un interrupteur */
export type SwitchFieldProps = {
  /** Texte de l'interrupteur */
  label: string
  /** Détermine si l'interrupteur est allumé */
  checked: boolean
  /** Appelé avec le nouvel état */
  onChange: (checked: boolean) => void
  /** Précision sous le texte */
  hint?: string
  /** Détermine si l'interrupteur est figé */
  disabled?: boolean
}
