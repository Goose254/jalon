// -- Imports bibliothèques --
import type {
  GuestAdminView,
  GuestInviteInput,
  GuestScopeRefInput,
  GuestScopeShareView,
  GuestScopeView,
  GuestShareInput,
  GuestSharesSummary,
} from '@jalon/shared'
import type { UseMutationResult } from '@tanstack/react-query'

/** Écritures sur les partages d'un élément */
export type GuestShareMutations = {
  share: UseMutationResult<GuestSharesSummary, Error, GuestShareInput>
  revoke: UseMutationResult<GuestSharesSummary, Error, string>
}

/** Variables du changement de visibilité d'un commentaire */
export type CommentVisibilityVariables = {
  commentId: string
  visible: boolean
}

/** Écritures sur les invités d'un projet ou d'un espace autonome */
export type GuestScopeMutations = {
  setSwitch: UseMutationResult<GuestScopeView, Error, boolean>
  revokeShare: UseMutationResult<void, Error, GuestScopeShareView>
}

/** Écritures de l'administration des invités */
export type GuestAdminMutations = {
  setSwitch: UseMutationResult<GuestAdminView, Error, boolean>
  deactivate: UseMutationResult<GuestAdminView, Error, string>
  activate: UseMutationResult<GuestAdminView, Error, string>
  remove: UseMutationResult<void, Error, string>
  invite: UseMutationResult<GuestAdminView, Error, GuestInviteInput>
  attach: UseMutationResult<GuestAdminView, Error, GuestScopeChange>
  detach: UseMutationResult<GuestAdminView, Error, GuestScopeChange>
}

/** Un rattachement à ajouter ou à retirer : l'invité et la portée */
export type GuestScopeChange = { guestId: string; scope: GuestScopeRefInput }
