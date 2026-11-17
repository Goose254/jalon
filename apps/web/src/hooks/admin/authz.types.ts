// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  AccessBinding,
  AdminGroup,
  AdminRole,
  GrantInput,
  GroupMember,
  NewRoleInput,
  RoleChange,
} from '@/types/admin/authz.types'

/** Variables de la modification d'un rôle */
export type RoleUpdateVariables = {
  id: string
  change: RoleChange
}

/** Mutations disponibles sur les rôles */
export type RoleMutations = {
  create: UseMutationResult<AdminRole, Error, NewRoleInput>
  update: UseMutationResult<AdminRole, Error, RoleUpdateVariables>
  remove: UseMutationResult<void, Error, string>
}

/** Variables du renommage d'un groupe */
export type GroupRenameVariables = {
  id: string
  name: string
}

/** Variables d'un ajout ou d'un retrait de membre */
export type GroupMemberVariables = {
  groupId: string
  userId: string
}

/** Mutations disponibles sur les groupes et leurs membres */
export type GroupMutations = {
  create: UseMutationResult<AdminGroup, Error, string>
  rename: UseMutationResult<AdminGroup, Error, GroupRenameVariables>
  remove: UseMutationResult<void, Error, string>
  addMember: UseMutationResult<GroupMember, Error, GroupMemberVariables>
  removeMember: UseMutationResult<void, Error, GroupMemberVariables>
}

/** Mutations disponibles sur les accords d'instance */
export type GrantMutations = {
  add: UseMutationResult<AccessBinding, Error, GrantInput>
  remove: UseMutationResult<void, Error, string>
}

/** Variables de l'accord qu'un administrateur se donne sur un projet */
export type SelfGrantVariables = {
  projectId: string
  role: string
}
