// -- Imports bibliothèques --
import type { ReactNode } from 'react'
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type {
  CollabStatus,
  CollabStopReason,
  CollabUser,
} from '@/components/ui/organisms/types/pageEditor.types'
import type { SpaceAccess } from '@/pages/spaces/shared/spaces.shared.types'
import type { PageView, SpaceView } from '@/types/spaces/spaces.types'

/** Propriétés de l'espace de travail : l'arbre à gauche, la page à droite */
export type SpaceWorkspaceProps = {
  space: SpaceView
  /** Page ouverte ; nulle quand seule la racine de l'espace est affichée */
  pageId: string | null
  /** Adresse d'une page dans le cadre courant (espace ou projet) */
  pagePath: (pageId: string) => string
  /** Adresse de la racine de l'espace dans le cadre courant */
  rootPath: string
  /** Adresse des paramètres de l'espace ; nulle pour la base d'un projet, dont les paramètres sont ceux du projet */
  settingsPath: string | null
  /** Détermine si l'espace de travail est dans le cadre d'un projet, sous son en-tête et ses onglets */
  inProject?: boolean
}

/** Propriétés du contenant en deux panneaux */
export type SpaceLayoutProps = {
  inProject: boolean
  tree: (collapse: () => void) => ReactNode
  children: ReactNode
}

/** Propriétés de la page ouverte */
export type PageViewProps = {
  space: SpaceView
  pageId: string
  pagePath: (pageId: string) => string
  /** Adresse de la racine de l'espace dans le cadre courant */
  rootPath: string
}

/** Propriétés du corps d'une page chargée */
export type PagePanelProps = {
  space: SpaceView
  page: PageView
  pagePath: (pageId: string) => string
  rootPath: string
}

/** Ce qu'une personne peut faire sur la page ouverte */
export type PageAccess = SpaceAccess & {
  /** Modifier le contenu : permission, page vivante, espace actif */
  edit: boolean
  comment: boolean
  moderate: boolean
  restrictPage: boolean
  removePage: boolean
}

/** Propriétés de la barre de titre d'une page */
export type PageTitleBarProps = {
  space: SpaceView
  page: PageView
  access: PageAccess
  pagePath: (pageId: string) => string
  rootPath: string
  users: readonly CollabUser[]
  /** État de la connexion ; nul quand la page n'est pas co-éditée (archivée) */
  status: CollabStatus | null
  readOnly: boolean
  actions: ReactNode
}

/** Propriétés de la liste des personnes connectées */
export type PresenceAvatarsProps = {
  users: readonly CollabUser[]
}

/** Propriétés de l'indicateur d'état de la connexion */
export type ConnectionBadgeProps = {
  status: CollabStatus
  readOnly: boolean
}

/** Propriétés du titre modifiable en place */
export type PageTitleEditorProps = {
  pageId: string
  title: string
  canEdit: boolean
}

/** Propriétés du menu d'actions de la page */
export type PageActionsMenuProps = {
  page: PageView
  space: SpaceView
  access: PageAccess
  onRestrictions: () => void
  onMove: () => void
  onArchive: () => void
}

/** Propriétés des bandeaux d'état au-dessus de l'éditeur */
export type PageBannersProps = {
  page: PageView
  access: PageAccess
  status: CollabStatus
  readOnly: boolean
  downgraded: boolean
  stop: CollabStopReason | null
  onRetry: () => void
  onRestore: () => void
  restoring: boolean
}

/** Propriétés de la boîte d'archivage d'une page */
export type ArchivePageDialogProps = {
  page: PageView | null
  rootPath: string
  onClose: () => void
}

/** Propriétés des sections sous l'éditeur */
export type PageSectionsProps = {
  space: SpaceView
  page: PageView
  access: PageAccess
  /** Appelé quand une version a été restaurée */
  onRestored: () => void
}

/** Propriétés communes aux sections d'une page */
export type PageSectionProps = {
  page: PageView
  access: PageAccess
  /** Personnes que l'on peut mentionner dans un commentaire */
  people: readonly { id: string; displayName: string }[]
  projectId: string | null
}

/** Permission lue sur une page */
export type PageHasPermission = (key: PermissionKey) => boolean
