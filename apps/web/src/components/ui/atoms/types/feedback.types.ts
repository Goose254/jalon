// -- Imports bibliothèques --
import type { ReactNode } from 'react'

/** Tons de statut : succès, alerte, danger, neutre, information */
export type StatusTone = 'ok' | 'warn' | 'danger' | 'neutral' | 'info'

/** Propriétés d'une pastille de statut */
export type StatusBadgeProps = {
  /** Ton de la pastille ; `outline` donne une pastille cernée sans fond */
  tone: StatusTone | 'outline'
  /** Texte de la pastille */
  children: ReactNode
}

/** Propriétés d'une alerte en ligne */
export type InlineAlertProps = {
  /** Ton de l'alerte */
  tone: StatusTone
  /** Contenu de l'alerte */
  children: ReactNode
}

/** Propriétés de la coche dessinée */
export type DrawnCheckProps = {
  /** Côté du dessin, en pixels */
  size?: number
}

/** Propriétés de la règle rayée */
export type BandedRuleProps = {
  /** Courte (72 px, sous un titre) ou longue (pleine largeur) */
  variant?: 'short' | 'long'
}

/** Propriétés d'un avatar à initiales */
export type UserAvatarProps = {
  /** Nom complet dont les initiales sont tirées */
  name: string
  /** Taille : 36 px ou 56 px */
  size?: 'md' | 'lg'
}
