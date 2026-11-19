// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

/** Un compte de service tel que l'administration le sert. */
export type ServiceAccountView = {
  id: string
  name: string
  description: string
  /** Faux quand le compte est désactivé : ses jetons ne servent plus et il ne détient plus rien. */
  active: boolean
  createdAt: Date
  createdBy: { id: string; displayName: string } | null
  /** Jetons ni révoqués ni expirés. */
  activeTokenCount: number
  /** Accords du compte sur des projets et des espaces. */
  grantCount: number
  /** Échéance la plus proche parmi les jetons actifs ; `null` sans jeton actif. */
  nextTokenExpiry: Date | null
  /** Dernier usage parmi tous ses jetons ; `null` quand aucun n'a servi. */
  lastUsedAt: Date | null
}

/** Le compte avec les clés de projet et d'espace qu'il tient effectivement, pour borner un jeton. */
export type ServiceAccountDetail = ServiceAccountView & { effectiveKeys: PermissionKey[] }

/** Un rôle que l'appelant peut accorder à un compte de service : de quoi le choisir, sans ses clés. */
export type GrantableRoleView = {
  id: string
  slug: string
  name: string
  scope: 'project' | 'space'
  isSystem: boolean
}

/** Un accord d'un compte de service : un rôle sur un projet ou un espace autonome. */
export type ServiceAccountGrantView = {
  id: string
  role: { id: string; slug: string; name: string; isSystem: boolean }
  scopeType: 'project' | 'space'
  project: { id: string; key: string; name: string } | null
  space: { id: string; key: string; name: string } | null
  grantedAt: Date
  /** Vrai quand l'appelant tient toutes les clés du rôle sur la ressource : lui seul peut en porter un jeton. */
  delegable: boolean
}

/** Restriction d'un jeton : chaque liste présente borne les droits du compte. */
export type TokenNarrowing = {
  permissions?: PermissionKey[]
  projects?: string[]
  spaces?: string[]
}

export type TokenState = 'active' | 'revoked' | 'expired'

/** Un jeton tel que l'administration le sert : jamais sa valeur, seulement de quoi le reconnaître. */
export type ApiTokenView = {
  id: string
  name: string
  prefix: string
  lastFour: string
  expiresAt: Date
  narrowing: TokenNarrowing | null
  state: TokenState
  createdAt: Date
  revokedAt: Date | null
  lastUsedAt: Date | null
  lastUsedIp: string | null
}

/** La réponse d'une création : la valeur du jeton, servie cette seule fois. */
export type CreatedApiToken = ApiTokenView & { token: string }
