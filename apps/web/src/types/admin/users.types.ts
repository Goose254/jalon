// -- Imports bibliothèques --
import type { AvatarRef } from '@jalon/shared'

/** Statut d'un compte */
export type UserStatus = 'invited' | 'active' | 'deactivated'

/** Méthode de connexion rattachée à un compte */
export type SignInProvider = 'local' | 'gitlab'

/** Lien encore ouvert pour un compte : invitation ou réinitialisation */
export type OpenLink = {
  id: string
  purpose: 'invite' | 'reset'
  expiresAt: string
}

/** Ligne de la liste des utilisateurs */
export type AdminUser = {
  id: string
  email: string
  displayName: string
  firstName: string
  lastName: string
  jobTitle: string | null
  /** Avatar du compte */
  avatar?: AvatarRef
  status: UserStatus
  isInstanceAdmin: boolean
  createdAt: string
  lastSignInAt: string | null
  signInProviders: SignInProvider[]
  openLink: OpenLink | null
}

/** Nombre de comptes par statut */
export type StatusCounts = Record<UserStatus, number>

/** Réponse de la liste des utilisateurs */
export type UsersResponse = {
  users: AdminUser[]
  counts: StatusCounts
}

/** Filtres de la liste : statut et recherche libre */
export type UserFilters = {
  status?: UserStatus
  q?: string
}

/** Facteurs d'authentification d'un compte */
export type UserFactors = {
  passwordSet: boolean
  totpEnrolled: boolean
  passkeyCount: number
  recoveryCodesLeft: number
}

/** Session ouverte d'un compte, vue par un administrateur */
export type AdminSession = {
  ref: string
  userAgent: string | null
  ip: string | null
  method: string
  createdAt: string
  lastSeenAt: string
}

/** Détail d'un compte */
export type UserDetail = {
  user: AdminUser
  factors: UserFactors
  sessions: AdminSession[]
}

/** Compte tel que renvoyé après un changement */
export type ChangedUser = {
  id: string
  email: string
  displayName: string
  status: UserStatus
  isInstanceAdmin: boolean
}

/** Changement du profil d'un compte par un administrateur */
export type UserProfileChange = {
  firstName?: string
  lastName?: string
  jobTitle?: string
  email?: string
}

/** Lien à transmettre (invitation ou réinitialisation) ; secret, affiché une seule fois */
export type IssuedLink = {
  link: string
  expiresAt: string
  mailSent: boolean
}

/** Invitation émise : le lien et le compte invité */
export type IssuedInvitation = IssuedLink & {
  id: string
  userId: string
}

/** Corps d'une invitation */
export type InviteInput = {
  email: string
  grantsAdmin: boolean
}
