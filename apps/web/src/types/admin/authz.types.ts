// -- Imports bibliothèques --
import type { AvatarRef } from '@jalon/shared'

/** Portée d'un rôle : l'instance entière, un projet ou un espace documentaire */
export type RoleScope = 'instance' | 'project' | 'space'

/** Rôle tel que l'administration le sert, avec ses clés et le nombre d'accords qui l'emploient */
export type AdminRole = {
  id: string
  slug: string
  name: string
  scope: RoleScope
  isSystem: boolean
  keys: string[]
  grantCount: number
}

/** Corps de création d'un rôle : une portée et des clés, ou une copie d'un rôle existant */
export type NewRoleInput = {
  name: string
  scope?: RoleScope
  keys?: string[]
  copyFrom?: string
}

/** Changement d'un rôle personnalisé : son nom, ses clés, ou les deux */
export type RoleChange = {
  name?: string
  keys?: string[]
}

/** Clé du catalogue avec les portées où elle s'accorde */
export type PermissionEntry = {
  key: string
  scopes: string[]
}

/** Domaine du catalogue des permissions et ses clés */
export type PermissionArea = {
  area: string
  keys: PermissionEntry[]
}

/** Groupe local et son effectif */
export type AdminGroup = {
  id: string
  name: string
  memberCount: number
}

/** Membre d'un groupe */
export type GroupMember = {
  id: string
  displayName: string
  email: string
  status: 'invited' | 'active' | 'deactivated'
  /** Avatar du compte */
  avatar?: AvatarRef
}

/** Rôle porté par un accord, sans ses clés */
export type BindingRole = {
  id: string
  slug: string
  name: string
  isSystem: boolean
}

/** Accord d'un groupe ; le projet est nul quand l'API ne le montre pas à l'appelant */
export type GroupGrant = {
  id: string
  role: BindingRole
  scope: RoleScope
  project: { id: string; key: string; name: string } | null
  /** Espace documentaire de l'accord ; nul hors portée d'espace, ou quand l'API ne le nomme pas */
  space: { id: string; key: string; name: string } | null
  grantedAt: string
}

/** Détail d'un groupe : ses membres et les accords qu'il porte */
export type GroupDetail = {
  group: AdminGroup
  members: GroupMember[]
  grants: GroupGrant[]
}

/** Accord d'un rôle à un compte ou à un groupe */
export type AccessBinding = {
  id: string
  principalType: 'user' | 'group'
  principalId: string
  name: string
  email: string | null
  /** Avatar d'un compte ; nul pour un groupe */
  avatar?: AvatarRef | null
  active: boolean
  memberCount: number | null
  role: BindingRole
  selfGranted: boolean
  grantedAt: string
}

/** Corps d'un accord d'instance : le détenteur et le rôle (identifiant ou identifiant court) */
export type GrantInput = {
  principalType: 'user' | 'group'
  principalId: string
  role: string
}

/** Projet vu par l'administrateur de l'instance : de quoi le reconnaître, rien de son contenu */
export type AdminProject = {
  id: string
  key: string
  name: string
  lead: { id: string; displayName: string } | null
  memberCount: number
  archived: boolean
}
