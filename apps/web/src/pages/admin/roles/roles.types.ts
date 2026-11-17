// -- Imports bibliothèques --
import type { UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { AdminRole, PermissionArea, RoleScope } from '@/types/admin/authz.types'

/** Changement des clés d'un rôle : ce qui s'ajoute et ce qui se retire */
export type KeyDiff = {
  added: string[]
  removed: string[]
}

/** Texte d'interface d'une permission, avec repli sur la clé brute */
export type PermissionText = {
  areaLabel: (area: string) => string
  keyLabel: (key: string) => string
  keyDescription: (key: string) => string | undefined
}

/** Brouillon d'édition d'un rôle personnalisé */
export type RoleDraft = {
  name: string
  keys: ReadonlySet<string>
  diff: KeyDiff
  nameChanged: boolean
  dirty: boolean
  setName: (name: string) => void
  toggle: (key: string, checked: boolean) => void
  reset: () => void
}

/** Demande de création d'un rôle : à vide, ou en copie d'un rôle existant */
export type RoleCreation = {
  source: AdminRole | null
}

/** Propriétés du tableau des rôles */
export type RolesTableProps = {
  /** Rôles de la portée, déjà triés */
  roles: readonly AdminRole[]
  scope: RoleScope
  onOpen: (role: AdminRole) => void
}

/** Propriétés du panneau d'édition d'un rôle */
export type RoleEditorPanelProps = {
  /** Rôle ouvert ; nul quand le panneau est fermé */
  role: AdminRole | null
  onClose: () => void
  /** Appelé pour dupliquer le rôle ouvert */
  onDuplicate: (role: AdminRole) => void
}

/** Propriétés du corps de l'éditeur d'un rôle */
export type RoleEditorBodyProps = {
  role: AdminRole
  draft: RoleDraft
  /** Catalogue complet, pour l'état de son chargement */
  catalogue: UseQueryResult<PermissionArea[], Error>
  /** Domaines valides pour la portée du rôle */
  areas: readonly PermissionArea[]
  onDuplicate: (role: AdminRole) => void
  onDeleted: () => void
}

/** Propriétés de la matrice des clés */
export type PermissionMatrixProps = {
  areas: readonly PermissionArea[]
  selected: ReadonlySet<string>
  /** Détermine si les cases sont figées (rôle système) */
  readOnly: boolean
  onToggle: (key: string, checked: boolean) => void
}

/** Propriétés d'un domaine de la matrice */
export type PermissionAreaGroupProps = {
  area: PermissionArea
  selected: ReadonlySet<string>
  readOnly: boolean
  onToggle: (key: string, checked: boolean) => void
}

/** Propriétés du résumé des changements */
export type ChangeSummaryProps = {
  diff: KeyDiff
}

/** Propriétés de la boîte de création d'un rôle */
export type NewRoleDialogProps = {
  /** Demande en cours ; nulle quand la boîte est fermée */
  creation: RoleCreation | null
  roles: readonly AdminRole[]
  /** Appelé à la fermeture, avec le rôle créé le cas échéant */
  onClose: (created?: AdminRole) => void
}

/** Propriétés de la confirmation de suppression */
export type DeleteRoleDialogProps = {
  role: AdminRole
  opened: boolean
  onClose: () => void
  onDeleted: () => void
}

/** Propriétés de la confirmation d'abandon des modifications */
export type DiscardDialogProps = {
  opened: boolean
  onDiscard: () => void
  onKeep: () => void
}
