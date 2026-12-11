// -- Imports bibliothèques --
import type { AvatarRef, PermissionKey, ProjectEntryTab } from '@jalon/shared'

/** Responsable d'un projet */
export type ProjectLead = {
  /** Identifiant du compte */
  id: string
  /** Nom affiché */
  displayName: string
}

/** Projet tel que l'API le sert, avec les permissions de la personne connectée sur lui */
export type Project = {
  /** Identifiant du projet */
  id: string
  /** Clé courte et immuable */
  key: string
  /** Nom du projet */
  name: string
  /** Description libre */
  description: string
  /** Catégorie libre */
  category: string | null
  /** Responsable, s'il y en a un */
  lead: ProjectLead | null
  /** Date d'archivage ; nulle pour un projet actif */
  archivedAt: string | null
  /** Date de création */
  createdAt: string
  /** Vrai quand le projet travaille par sprints */
  sprintsEnabled: boolean
  /** Vrai quand le projet suit le temps passé sur ses tickets */
  timeTrackingEnabled: boolean
  /** Onglet d'ouverture pour qui suit le choix du projet */
  entryTab: ProjectEntryTab
  /** Permissions de la personne connectée sur ce projet */
  permissions: readonly PermissionKey[]
}

/** Filtre de la liste : projets actifs, archivés ou tous */
export type ProjectStateFilter = 'active' | 'archived' | 'all'

/** Corps de création d'un projet */
export type CreateProjectInput = {
  key: string
  name: string
  description?: string
  category?: string
  leadId?: string
}

/** Corps de modification des réglages ; la clé n'en fait pas partie */
export type UpdateProjectInput = {
  name?: string
  description?: string
  category?: string | null
  leadId?: string | null
  entryTab?: ProjectEntryTab
  timeTrackingEnabled?: boolean
}

/** Nature de ce qui détient un rôle sur un projet */
export type PrincipalType = 'user' | 'group'

/** Rôle tel que les membres le portent */
export type MemberRole = {
  id: string
  slug: string
  name: string
  isSystem: boolean
}

/** Ce que détient un accord de projet : un compte, un groupe ou un compte de service (qu'on n'ajoute pas depuis cet écran) */
export type MemberPrincipalType = PrincipalType | 'service_account'

/** Accord d'un rôle à un compte ou à un groupe sur un projet */
export type ProjectMember = {
  /** Identifiant de l'accord */
  id: string
  principalType: MemberPrincipalType
  /** Identifiant du compte ou du groupe */
  principalId: string
  /** Nom du compte ou du groupe */
  name: string
  /** Adresse e-mail d'un compte ; nulle pour un groupe */
  email: string | null
  /** Intitulé de poste d'une personne, ou null */
  jobTitle?: string | null
  /** Avatar d'un compte ; nul pour un groupe */
  avatar?: AvatarRef | null
  /** Faux pour un compte désactivé ou invité */
  active: boolean
  /** Effectif d'un groupe ; nul pour un compte */
  memberCount: number | null
  role: MemberRole
  /** Vrai quand un administrateur d'instance s'est accordé lui-même ce rôle */
  selfGranted: boolean
  grantedAt: string
}

/** Rôle proposé à l'ajout d'un membre */
export type GrantableRole = MemberRole & {
  /** Clés du rôle */
  keys: readonly PermissionKey[]
  /** Faux quand la personne connectée ne détient pas l'une des clés du rôle */
  grantable: boolean
}

/** Corps d'ajout d'un membre */
export type AddMemberInput = {
  principalType: PrincipalType
  principalId: string
  /** Identifiant ou clé du rôle */
  role: string
}

/** Variables du changement de rôle d'un accord */
export type ChangeRoleInput = {
  bindingId: string
  role: string
}
