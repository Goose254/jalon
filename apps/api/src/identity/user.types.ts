// -- Imports bibliothèques --
import type { AvatarColor, AvatarRef } from '@jalon/shared'

export type UserStatus = 'invited' | 'active' | 'deactivated'

/** Ce que le reste de l'application sait d'un compte ; aucun identifiant de connexion n'en fait partie. */
export type UserRecord = {
  id: string
  email: string
  displayName: string
  status: UserStatus
  isInstanceAdmin: boolean
}

/** Un compte qui se connecte : une personne, ou un invité qui n'atteint que la surface qui lui est ouverte. */
export type SignInAccount = UserRecord & { kind: 'person' | 'guest' }

/** Identité d'affichage d'un compte (l'adresse d'un compte de service ou d'un invité est vide). */
export type AccountIdentity = {
  id: string
  displayName: string
  email: string
  kind: 'person' | 'service_account' | 'guest'
}

export type SignInProvider = 'local' | 'gitlab'

/** Invitation ou lien de réinitialisation encore ouvert pour un compte. */
export type OpenLink = {
  id: string
  purpose: 'invite' | 'reset' | 'guest'
  expiresAt: Date
}

/** Ligne de l'administration : un compte, ses méthodes de connexion et son lien ouvert le plus récent. */
export type UserListItem = UserRecord & {
  firstName: string
  lastName: string
  jobTitle: string | null
  avatarColor: AvatarColor | null
  avatar: AvatarRef
  createdAt: Date
  lastSignInAt: Date | null
  signInProviders: SignInProvider[]
  openLink: OpenLink | null
}

export type UserFilter = {
  status?: UserStatus
  q?: string
}

export type StatusCounts = Record<UserStatus, number>

/** Changement d'état demandé par un administrateur. */
export type UserChange = { status: 'active' | 'deactivated' } | { isInstanceAdmin: boolean }

/** Résultat d'un changement : le compte modifié ou le motif du refus. */
export type UserChangeResult =
  { kind: 'changed'; user: UserRecord } | { kind: 'not_found' | 'wrong_state' | 'last_admin' }
