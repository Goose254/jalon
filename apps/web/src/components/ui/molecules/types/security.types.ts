// -- Imports internes --
import type { IconName } from '@/components/ui/atoms/types/icon.types'

/** Niveau de force d'un mot de passe : 0 (rien saisi) à 4 */
export type PasswordStrengthLevel = 0 | 1 | 2 | 3 | 4

/** Propriétés de la jauge de force d'un mot de passe */
export type PasswordStrengthMeterProps = {
  /** Niveau à dessiner : autant de barres colorées que de niveaux */
  level: PasswordStrengthLevel
  /** Phrase affichée sous les barres, annoncée à chaque changement de niveau */
  label: string
  /** Nom de la jauge pour les lecteurs d'écran */
  meterLabel: string
}

/** Libellés des actions de la grille de codes de secours */
export type RecoveryCodeGridLabels = {
  /** Bouton qui copie les codes */
  copy: string
  /** Bouton de copie une fois les codes copiés */
  copied: string
  /** Bouton qui télécharge les codes */
  download: string
  /** Nom de la liste des codes pour les lecteurs d'écran */
  list: string
}

/** Propriétés de la grille de codes de secours */
export type RecoveryCodeGridProps = {
  /** Codes à afficher, dans l'ordre, numérotés à partir de 1 */
  codes: readonly string[]
  /** Libellés des actions et de la liste */
  labels: RecoveryCodeGridLabels
  /** Nom du fichier téléchargé */
  fileName: string
  /** Ligne d'en-tête du fichier téléchargé */
  fileHeader?: string
}

/** Propriétés du code QR */
export type QrCodeProps = {
  /** Texte encodé dans le code */
  value: string
  /** Description du code pour les lecteurs d'écran */
  label: string
}

/** Propriétés d'une carte de choix, à poser dans un groupe de cartes de même nom */
export type ChoiceCardProps = {
  /** Nom du groupe : les cartes de même nom s'excluent */
  name: string
  /** Valeur portée par la carte */
  value: string
  /** Détermine si la carte est la choisie */
  checked: boolean
  /** Appelé avec la valeur de la carte quand elle est choisie */
  onChange: (value: string) => void
  /** Icône de la carte */
  icon: IconName
  /** Titre de la carte */
  title: string
  /** Phrase d'explication */
  description: string
  /** Détermine si la première apparition donne le focus à la carte */
  autoFocus?: boolean
}

/** Libellés du bouton de copie de la clé */
export type SecretKeyLabels = {
  /** Bouton qui copie la clé */
  copy: string
  /** Bouton de copie une fois la clé copiée */
  copied: string
}

/** Propriétés de la clé à saisir à la main */
export type SecretKeyBoxProps = {
  /** Clé brute, affichée par groupes de quatre caractères et copiée sans espace */
  value: string
  /** Libellés du bouton de copie */
  labels: SecretKeyLabels
}

/** Règle d'une liste de règles, remplie ou non */
export type RuleItem = {
  /** Texte de la règle */
  label: string
  /** Détermine si la règle est remplie */
  met: boolean
}

/** Propriétés de la liste de règles */
export type RuleListProps = {
  /** Règles, de haut en bas */
  items: readonly RuleItem[]
}

/** Libellés de la valeur secrète montrée une seule fois */
export type SecretRevealLabels = {
  /** Nom du champ en lecture seule */
  field: string
  /** Avertissement : la valeur ne sera plus montrée */
  warning: string
  /** Bouton qui copie la valeur */
  copy: string
  /** Bouton de copie une fois la valeur copiée */
  copied: string
  /** Message quand le presse-papiers n'est pas disponible */
  unavailable: string
  /** Case qui confirme que la valeur est conservée */
  acknowledge: string
}

/** Propriétés de la valeur secrète montrée une seule fois */
export type SecretRevealProps = {
  /** Valeur secrète ; elle n'est tenue que par l'état de l'appelant et disparaît du DOM avec le composant */
  value: string
  /** Libellés du champ, de l'avertissement et de la copie */
  labels: SecretRevealLabels
  /** Détermine si la personne a confirmé avoir conservé la valeur */
  acknowledged: boolean
  /** Appelé quand la confirmation change */
  onAcknowledge: (acknowledged: boolean) => void
}

/** État de la copie d'une valeur secrète : rien, copié, ou presse-papiers indisponible */
export type SecretCopyState = 'idle' | 'copied' | 'unavailable'
