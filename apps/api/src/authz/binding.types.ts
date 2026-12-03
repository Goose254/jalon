// -- Imports bibliothèques --
import type { AvatarRef, PermissionKey, RoleScope } from '@jalon/shared'

export type PrincipalType = 'user' | 'group' | 'service_account'

/** Le rôle d'un accord, avec les clés effectives pour les contrôles. */
export type BindingRole = {
  id: string
  slug: string
  name: string
  scope: RoleScope
  isSystem: boolean
  keys: PermissionKey[]
}

/** Un accord avec le compte ou le groupe qui le détient. */
export type BindingRow = {
  id: string
  principalType: PrincipalType
  principalId: string
  /** Nom d'affichage du compte, ou nom du groupe. */
  name: string
  email: string | null
  /** Intitulé de poste d'une personne, quand elle en a renseigné un. */
  jobTitle: string | null
  /** Avatar d'une personne ; `null` pour un groupe. */
  avatar: AvatarRef | null
  /** Faux pour un compte invité ou désactivé, ou un compte de service désactivé : ses accords restent mais ne valent rien. */
  active: boolean
  /** Effectif d'un groupe ; `null` pour un compte. */
  memberCount: number | null
  role: BindingRole
  scopeType: RoleScope
  scopeId: string | null
  selfGranted: boolean
  grantedAt: Date
}

/** Accord d'un groupe, avec le projet ou l'espace qu'il vise quand il y en a un. */
export type GroupGrantRow = {
  id: string
  role: BindingRole
  scopeType: RoleScope
  project: { id: string; key: string; name: string } | null
  space: { id: string; key: string; name: string } | null
  grantedAt: Date
}

export type NewBinding = {
  principalType: PrincipalType
  principalId: string
  roleId: string
  scopeType: RoleScope
  scopeId: string | null
  grantedById: string
  selfGranted?: boolean
}

/** Ce qui reste d'un accord retiré, pour l'audit. */
export type BindingSummary = {
  principalType: PrincipalType
  principalId: string
  roleSlug: string
}

export type PrincipalState = 'ok' | 'inactive' | 'unknown'
