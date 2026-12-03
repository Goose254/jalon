// -- Imports internes --
// -- Imports bibliothèques --
import type { AvatarRef } from '@jalon/shared'

// -- Imports internes --
import type { BindingRow } from './binding.types.js'

/** Un accord tel que les routes le servent : le détenteur, le rôle (sans ses clés) et l'origine de l'accord. */
export type BindingView = {
  id: string
  principalType: 'user' | 'group' | 'service_account'
  /** Ce que le détenteur est, pour l'afficher à part : une personne, un groupe ou un compte de service. */
  kind: 'person' | 'group' | 'service_account'
  principalId: string
  name: string
  email: string | null
  jobTitle: string | null
  avatar: AvatarRef | null
  active: boolean
  memberCount: number | null
  role: { id: string; slug: string; name: string; isSystem: boolean }
  selfGranted: boolean
  grantedAt: Date
}

export const toBindingView = (row: BindingRow): BindingView => ({
  id: row.id,
  principalType: row.principalType,
  kind: row.principalType === 'user' ? 'person' : row.principalType,
  principalId: row.principalId,
  name: row.name,
  email: row.email,
  jobTitle: row.jobTitle,
  avatar: row.avatar,
  active: row.active,
  memberCount: row.memberCount,
  role: { id: row.role.id, slug: row.role.slug, name: row.role.name, isSystem: row.role.isSystem },
  selfGranted: row.selfGranted,
  grantedAt: row.grantedAt,
})
