// -- Imports bibliothèques --
import type { ReactNode } from 'react'

/** Lien d'une liste de liens de bas de formulaire */
export type AuthLinkItem = {
  /** Texte du lien */
  label: string
  /** Appelé au clic */
  onClick: () => void
}

/** Propriétés de la liste de liens de bas de formulaire */
export type AuthLinksProps = {
  /** Liens, de haut en bas */
  links: readonly AuthLinkItem[]
  /** Détermine si le premier lien reçoit le focus à l'affichage */
  autoFocusFirst?: boolean
}

/** Propriétés du séparateur à légende */
export type AuthDividerProps = {
  /** Détermine si le séparateur n'a aucune marge propre (dans une pile qui espace déjà) */
  compact?: boolean
  /** Légende centrée entre les deux filets */
  children: ReactNode
}

/** Propriétés de l'attente d'une clé d'accès */
export type PasskeyWaitingProps = {
  /** Phrase en gras sous le cercle */
  title: string
  /** Consigne sous le titre */
  text: string
}
