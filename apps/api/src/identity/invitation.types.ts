// -- Imports bibliothèques --
import type { Language } from '@jalon/shared'

/** `guest` : l'invitation d'un compte invité, qui ne s'accepte que par mot de passe et second facteur. */
export type InvitationPurpose = 'invite' | 'reset' | 'guest'

/**
 * Invitation encore utilisable : ni acceptée, ni révoquée, ni expirée. Une invitation (`invite`, `guest`) vise un
 * compte encore invité ; une réinitialisation (`reset`) vise un compte actif.
 */
export type OpenInvitation = {
  id: string
  userId: string
  email: string
  purpose: InvitationPurpose
  grantsAdmin: boolean
  expiresAt: Date
}

export type InvitationRow = OpenInvitation & {
  tokenHash: string
  acceptedAt: Date | null
  revokedAt: Date | null
  userStatus: 'invited' | 'active' | 'deactivated'
}

export type NewInvitation = {
  email: string
  displayName: string
  /** Langue d'un compte créé par l'invitation : celle de l'instance. */
  language: Language
  /** Genre du compte : une invitation ne réutilise qu'un compte encore invité du même genre. */
  kind: 'person' | 'guest'
  grantsAdmin: boolean
  invitedById: string | null
  tokenHash: string
  expiresAt: Date
}

/** Résultat d'une création : le compte existe déjà et n'est plus à inviter, ou l'invitation est posée. */
export type CreatedInvitation =
  { kind: 'created'; id: string; userId: string } | { kind: 'user_exists' }

export type NewReset = {
  email: string
  invitedById: string | null
  tokenHash: string
  expiresAt: Date
}

/** Résultat de la pose d'un lien de réinitialisation. */
export type CreatedReset =
  | { kind: 'created'; id: string; userId: string }
  | { kind: 'user_unknown' }
  | { kind: 'user_not_active' }

export type InvitationInput = {
  email: string
  displayName?: string
  /** Absent : une personne. */
  kind?: 'person' | 'guest'
  grantsAdmin?: boolean
  invitedById?: string | null
}

export type IssuedInvitation = {
  id: string
  userId: string
  /** Lien à transmettre ; il contient le jeton, qui n'est conservé nulle part ailleurs. */
  link: string
  expiresAt: Date
  mailSent: boolean
}

/** Identité du fournisseur à rattacher au compte au moment où l'invitation est consommée. */
export type LinkedIdentity = {
  provider: 'gitlab'
  subject: string
  username: string
}
