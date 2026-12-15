// -- Imports bibliothèques --
import type { GuestScopeGuestView, GuestScopeShareView, GuestSharesSummary } from '@jalon/shared'

// -- Imports internes --
import type { GuestShareMutations } from '@/hooks/guests/types'
import type { GuestScopeRef, GuestShareTarget } from '@/types/guests/guest.types'

/** Propriétés du bandeau des partages d'un élément */
export type GuestShareBarProps = {
  target: GuestShareTarget
}

/** Propriétés de la boîte des partages d'un élément */
export type GuestShareDialogProps = {
  target: GuestShareTarget
  summary: GuestSharesSummary
  mutations: GuestShareMutations
  onClose: () => void
}

/** Propriétés du formulaire d'ajout d'un partage */
export type GuestShareFormProps = {
  target: GuestShareTarget
  summary: GuestSharesSummary
  mutations: GuestShareMutations
}

/** Propriétés de la section « Invités » d'un projet ou d'un espace */
export type GuestScopeTabProps = {
  scope: GuestScopeRef
}

/** Propriétés de la liste des invités d'un projet ou d'un espace */
export type GuestScopeTableProps = {
  scope: GuestScopeRef
  guests: readonly GuestScopeGuestView[]
}

/** Propriétés des partages d'un invité dans la liste */
export type GuestScopeSharesProps = {
  shares: readonly GuestScopeShareView[]
  onRevoke: (share: GuestScopeShareView) => void
  busy: boolean
}

/** Clé du texte d'un refus de partage */
export type ShareErrorKey =
  | 'guests_disabled'
  | 'guest_unknown'
  | 'guest_inactive'
  | 'guest_share_limit'
  | 'page_restricted'
  | 'page_not_shareable'
  | 'invalidExpiry'
  | 'forbidden'
  | 'generic'

/** Clé du texte d'un refus sur les invités d'un projet ou d'un espace */
export type ScopeErrorKey =
  'guests_disabled' | 'guest_email_refused' | 'guest_limit' | 'forbidden' | 'generic'
