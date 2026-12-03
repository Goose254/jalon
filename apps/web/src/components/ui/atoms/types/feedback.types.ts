// -- Imports bibliothèques --
import type { ReactNode } from 'react'
import type { AvatarColor } from '@jalon/shared'

// -- Imports internes --
import type { ActorKind } from '@/types/shared/actor.types'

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
  /** Détermine si l'avatar est celui d'une application (compte de service) : icône neutre au lieu des initiales */
  application?: boolean
  /** Couleur choisie dans la palette du thème ; absente : la couleur d'origine */
  color?: AvatarColor | null
}

/** Propriétés du nom d'un auteur, suivi de la mention « Application » pour un compte de service */
export type ActorNameProps = {
  /** Nom affiché */
  name: string
  /** Nature de l'auteur ; absente, une personne */
  kind?: ActorKind
}
