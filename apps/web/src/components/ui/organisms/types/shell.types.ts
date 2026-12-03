// -- Imports bibliothèques --
import type { AvatarRef } from '@jalon/shared'

// -- Imports internes --
import type { BreadcrumbItem } from '@/components/ui/organisms/types/layout.types'
import type { AppNotification } from '@/types/notifications/notifications.types'
import type { MatchRange, SearchHit } from '@/types/search/search.types'
import type { PageNotification } from '@/types/spaces/spaces.types'

/** Propriétés de la barre du haut */
export type TopbarProps = {
  /** Entrées du fil d'Ariane */
  crumbs: readonly BreadcrumbItem[]
  /** Nom de la personne connectée */
  userName: string
  /** Adresse e-mail de la personne connectée */
  userEmail: string
  /** Identifiant de la personne connectée, pour son image */
  userId?: string
  /** Avatar de la personne connectée */
  userAvatar?: AvatarRef
  /** Appelé au clic sur « Se déconnecter » */
  onSignOut: () => void
  /** Ouvre le tiroir de navigation ; absent, la barre n'offre pas ce bouton */
  onOpenNav?: () => void
}

/** Propriétés de la recherche globale */
export type GlobalSearchProps = {
  /** Détermine si le champ est replié en bouton : la barre du haut manque de place pour le fil d'Ariane entier */
  collapsed?: boolean
}

/** Propriétés d'un texte dont des passages sont surlignés */
export type HighlightedTextProps = {
  /** Texte brut à afficher */
  text: string
  /** Passages à surligner, en positions de caractères */
  matches: readonly MatchRange[]
}

/** Propriétés d'un résultat de la recherche */
export type SearchOptionProps = {
  hit: SearchHit
  /** Identifiant de l'élément, repris par `aria-activedescendant` */
  id: string
  /** Détermine si le résultat est celui des flèches */
  active: boolean
  onChoose: (hit: SearchHit) => void
  onHover: () => void
}

/** Propriétés de la liste de résultats de la recherche */
export type SearchPanelProps = {
  /** Identifiant de la liste, repris par `aria-controls` */
  listboxId: string
  results: readonly SearchHit[]
  state: 'prompt' | 'loading' | 'error' | 'empty' | 'ready'
  active: number
  optionId: (index: number) => string
  onChoose: (hit: SearchHit) => void
  onHover: (index: number) => void
  /** Case « Rechercher dans ce projet seulement » : absente hors d'un projet */
  scope: { checked: boolean; onChange: (checked: boolean) => void } | null
}

/** Propriétés d'une notification du panneau */
export type NotificationItemProps = {
  notification: AppNotification
  /** Appelé au clic : la notification est marquée lue et le panneau se ferme */
  onOpen: (notification: AppNotification) => void
}

/** Propriétés d'une mention de page du panneau */
export type PageNotificationItemProps = {
  notification: PageNotification
  onOpen: (notification: PageNotification) => void
}

/** Propriétés du panneau des notifications */
export type NotificationPanelProps = {
  /** Nombre de notifications non lues ; à zéro, « Tout marquer comme lu » est désactivé */
  unread: number
  /** Identifiant du titre, qui nomme la fenêtre du panneau */
  titleId: string
  /** Ferme le panneau */
  onClose: () => void
}

/** Une notification de l'une des deux sources, ticket ou page, dans la liste unique du panneau */
export type MergedNotification =
  | { source: 'issue'; notification: AppNotification }
  | { source: 'page'; notification: PageNotification }
