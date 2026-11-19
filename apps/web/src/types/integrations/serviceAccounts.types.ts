// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

/** Compte de service : l'identité d'une application, sans mot de passe ni accès à l'interface */
export type ServiceAccount = {
  id: string
  name: string
  description: string
  /** Faux quand le compte est désactivé : ses jetons ne servent plus */
  active: boolean
  createdAt: string
  createdBy: { id: string; displayName: string } | null
  /** Jetons ni révoqués ni expirés */
  activeTokenCount: number
  /** Accords du compte sur des projets et des espaces */
  grantCount: number
  /** Échéance la plus proche parmi les jetons actifs ; nulle sans jeton actif */
  nextTokenExpiry: string | null
  /** Dernier usage parmi tous ses jetons ; nul quand aucun n'a servi */
  lastUsedAt: string | null
}

/** Compte de service avec les clés de projet et d'espace que ses accords lui donnent, pour borner un jeton */
export type ServiceAccountDetail = ServiceAccount & {
  effectiveKeys: PermissionKey[]
}

/** Rôle que l'appelant peut accorder à un compte de service : de quoi le choisir, sans ses clés */
export type GrantableRole = {
  id: string
  slug: string
  name: string
  scope: GrantScope
  isSystem: boolean
}

/** Saisie de la création d'un compte de service */
export type NewServiceAccountInput = {
  name: string
  description?: string
}

/** Changement du nom ou de la description d'un compte */
export type ServiceAccountChange = {
  name?: string
  description?: string
}

/** Modification d'un compte de service */
export type UpdateServiceAccountInput = {
  id: string
  change: ServiceAccountChange
}

/** Suppression d'un compte ; `force` révoque ses jetons actifs */
export type DeleteServiceAccountInput = {
  id: string
  force: boolean
}

/** Portée d'un accord de compte de service */
export type GrantScope = 'project' | 'space'

/** Projet ou espace nommé par un accord */
export type GrantTarget = { id: string; key: string; name: string }

/** Accord d'un compte de service : un rôle sur un projet ou un espace autonome */
export type ServiceAccountGrant = {
  id: string
  role: { id: string; slug: string; name: string; isSystem: boolean }
  scopeType: GrantScope
  project: GrantTarget | null
  space: GrantTarget | null
  grantedAt: string
  /** Vrai quand la personne connectée détient tout ce que le rôle donne sur la ressource : elle seule peut en porter un jeton */
  delegable: boolean
}

/** Saisie d'un accord : un rôle et un projet ou un espace */
export type NewGrantInput = {
  accountId: string
  role: string
  scope: GrantScope
  targetId: string
}

/** Retrait d'un accord */
export type RemoveGrantInput = {
  accountId: string
  bindingId: string
}

/** Restriction d'un jeton : chaque liste présente borne les droits du compte */
export type TokenNarrowing = {
  permissions?: PermissionKey[]
  projects?: string[]
  spaces?: string[]
}

/** État d'un jeton */
export type TokenState = 'active' | 'revoked' | 'expired'

/** Jeton d'API tel que l'administration le sert : jamais sa valeur */
export type ApiToken = {
  id: string
  name: string
  prefix: string
  lastFour: string
  expiresAt: string
  narrowing: TokenNarrowing | null
  state: TokenState
  createdAt: string
  revokedAt: string | null
  lastUsedAt: string | null
  lastUsedIp: string | null
}

/** Réponse d'une création : la valeur complète du jeton, servie cette seule fois */
export type CreatedApiToken = ApiToken & { token: string }

/** Saisie de la création d'un jeton */
export type NewTokenInput = {
  accountId: string
  name: string
  expiresAt: string
  permissions?: PermissionKey[]
  projects?: string[]
  spaces?: string[]
}

/** Révocation d'un jeton */
export type RevokeTokenInput = {
  accountId: string
  tokenId: string
}
