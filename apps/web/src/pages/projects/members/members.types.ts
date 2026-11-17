// -- Imports internes --
import type { GrantableRole, Project, ProjectMember } from '@/types/projects/projects.types'

/** Propriétés de l'onglet des membres */
export type MembersTabProps = {
  project: Project
}

/** Propriétés du tableau des membres */
export type MembersTableProps = {
  members: readonly ProjectMember[]
  /** Rôles proposables ; vide tant qu'ils ne sont pas chargés */
  roles: readonly GrantableRole[]
  /** Détermine si la personne gère les membres : rôle modifiable et retrait proposé */
  canManage: boolean
  /** Identifiant de l'accord dont le rôle est en cours de changement */
  changingId: string | null
  onChangeRole: (member: ProjectMember, roleId: string) => void
  onRemove: (member: ProjectMember) => void
}

/** Propriétés de l'identité d'un membre */
export type MemberCellProps = {
  member: ProjectMember
}

/** Propriétés de la cellule de rôle */
export type RoleCellProps = {
  member: ProjectMember
  roles: readonly GrantableRole[]
  canManage: boolean
  pending: boolean
  onChange: (roleId: string) => void
}

/** Propriétés de la boîte d'ajout d'un membre */
export type AddMemberDialogProps = {
  projectId: string
  /** Rôles proposables ; null tant qu'ils chargent */
  roles: readonly GrantableRole[] | null
  rolesFailed: boolean
  opened: boolean
  onClose: () => void
}

/** Propriétés de la confirmation de retrait */
export type RemoveMemberDialogProps = {
  projectId: string
  /** Accord à retirer ; nul quand la boîte est fermée */
  member: ProjectMember | null
  onClose: () => void
}

/** Clé du texte d'un refus sur les membres */
export type MemberErrorKey =
  'last_admin' | 'inactive_user' | 'already_member' | 'forbidden' | 'notFound' | 'generic'

/** Propriétés du message d'un refus sur les membres */
export type MemberErrorProps = {
  error: Error
}
