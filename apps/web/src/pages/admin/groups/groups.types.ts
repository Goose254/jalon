// -- Imports internes --
import type { GroupMutations } from '@/hooks/admin/authz.types'
import type { AdminGroup, GroupDetail, GroupGrant, GroupMember } from '@/types/admin/authz.types'

/** Propriétés du tableau des groupes */
export type GroupsTableProps = {
  groups: readonly AdminGroup[]
  onOpen: (group: AdminGroup) => void
}

/** Propriétés de la boîte de nom d'un groupe : création (groupe nul) ou renommage */
export type GroupNameDialogProps = {
  opened: boolean
  /** Groupe à renommer ; nul pour en créer un */
  group: AdminGroup | null
  /** Appelé à la fermeture, avec le groupe enregistré le cas échéant */
  onClose: (saved?: AdminGroup) => void
}

/** Propriétés du panneau d'un groupe */
export type GroupPanelProps = {
  /** Groupe ouvert ; nul quand le panneau est fermé */
  group: AdminGroup | null
  onClose: () => void
}

/** Propriétés du corps du panneau d'un groupe */
export type GroupBodyProps = {
  detail: GroupDetail
  onDeleted: () => void
}

/** Propriétés de la section des membres */
export type GroupMembersSectionProps = {
  groupId: string
  members: readonly GroupMember[]
}

/** Propriétés du tableau des membres */
export type GroupMembersTableProps = {
  members: readonly GroupMember[]
  /** Détermine si un retrait est en cours : les boutons attendent */
  busy: boolean
  onRemove: (member: GroupMember) => void
}

/** Propriétés de l'ajout d'un membre */
export type MemberAdderProps = {
  groupId: string
  addMember: GroupMutations['addMember']
}

/** Propriétés de la section des accords du groupe */
export type GroupGrantsSectionProps = {
  grants: readonly GroupGrant[]
}

/** Propriétés de la confirmation de suppression d'un groupe */
export type DeleteGroupDialogProps = {
  group: AdminGroup
  opened: boolean
  onClose: () => void
  onDeleted: () => void
}
