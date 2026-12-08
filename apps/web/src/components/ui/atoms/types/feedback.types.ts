// -- Imports bibliothèques --
import type { ReactNode } from 'react'
import type { AvatarRef, EpicColor } from '@jalon/shared'

// -- Imports internes --
import type { AvatarPerson } from '@/components/ui/atoms/types/avatar.types'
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

/** Propriétés de la pastille d'un epic */
export type EpicBadgeProps = {
  /** Couleur de l'epic ; nulle, la pastille cernée sans fond */
  color: EpicColor | null
  /** Infobulle : le nom complet quand la pastille le rogne */
  title?: string
  /** Nom de l'epic, en texte ou en lien */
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

/** Propriétés d'un avatar */
export type UserAvatarProps = {
  /** Le compte, tel que l'API le cite : l'avatar choisit lui-même initiales, image intégrée ou image déposée */
  person: AvatarPerson
  /** Taille : petite (en ligne avec un texte), 36 px ou 56 px */
  size?: 'sm' | 'md' | 'lg'
}

/** Propriétés du nom d'un auteur, suivi de la mention « Application » pour un compte de service */
export type ActorNameProps = {
  /** Nom affiché */
  name: string
  /** Nature de l'auteur ; absente, une personne */
  kind?: ActorKind
  /** Identifiant du compte, pour l'image de son avatar */
  id?: string
  /** Avatar du compte ; avec lui ou avec l'identifiant, un petit avatar précède le nom */
  avatar?: AvatarRef
}
