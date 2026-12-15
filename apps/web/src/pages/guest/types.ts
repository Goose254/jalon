// -- Imports bibliothèques --
import type { GuestCommentView, GuestMeView, GuestTicketView } from '@jalon/shared'

/** Propriétés de l'écran affiché quand un élément partagé n'est plus lisible */
export type GuestMissingProps = {
  /** Vrai pour un refus (élément retiré, expiré) ; faux pour une panne, qui propose de réessayer */
  missing: boolean
  onRetry: () => void
}

/** Propriétés des commentaires d'un ticket partagé */
export type GuestCommentsProps = {
  ticket: GuestTicketView
}

/** Propriétés d'un commentaire lu par l'invité */
export type GuestCommentItemProps = {
  comment: GuestCommentView
}

/** Propriétés du champ de commentaire de l'invité */
export type GuestCommentFormProps = {
  shareId: string
}

/** Propriétés du détail d'un ticket partagé */
export type GuestTicketFactsProps = {
  ticket: GuestTicketView
}

/** Propriétés des préférences de l'invité */
export type GuestPreferencesCardProps = {
  me: GuestMeView
}
