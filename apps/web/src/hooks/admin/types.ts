// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type { AccessDecision, AccessRequest } from '@/types/admin/requests.types'
import type {
  AdminUser,
  ChangedUser,
  IssuedInvitation,
  IssuedLink,
  InviteInput,
  UserProfileChange,
} from '@/types/admin/users.types'

/** Options d'une mutation d'administration */
export type AdminMutationOptions = {
  /** Détermine si le résultat est un secret à ne pas garder en cache (lien d'invitation ou de réinitialisation) */
  secret?: boolean
}

/** Mutations disponibles sur un compte */
export type UserMutations = {
  setRole: UseMutationResult<ChangedUser, Error, boolean>
  changeProfile: UseMutationResult<AdminUser, Error, UserProfileChange>
  deactivate: UseMutationResult<ChangedUser, Error, void>
  reactivate: UseMutationResult<ChangedUser, Error, void>
  resetLink: UseMutationResult<IssuedLink, Error, void>
  revokeAll: UseMutationResult<void, Error, void>
  revokeSession: UseMutationResult<void, Error, string>
}

/** Mutations disponibles sur les invitations */
export type InvitationMutations = {
  invite: UseMutationResult<IssuedInvitation, Error, InviteInput>
  renew: UseMutationResult<IssuedInvitation, Error, string>
  revoke: UseMutationResult<void, Error, string>
}

/** Mutation de décision sur une demande d'accès */
export type DecisionVariables = {
  id: string
  decision: AccessDecision
}

/** Résultat de la décision sur une demande d'accès */
export type DecisionMutation = UseMutationResult<AccessRequest, Error, DecisionVariables>

/** Recherche à frappe différée */
export type DebouncedSearch = {
  /** Texte tel que saisi */
  input: string
  /** Met à jour le texte saisi */
  setInput: (value: string) => void
  /** Texte envoyé à l'API, après la pause et sans espaces de bord */
  query: string
}
