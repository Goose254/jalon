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

/** Propriétés de l'espace de travail : la page ou le dossier ouvert, l'arbre étant dans la navigation */
export type SpaceWorkspaceProps = {
  space: SpaceView
  /** Page ouverte ; nulle quand seule la racine de l'espace est affichée */
  pageId: string | null
  /** Adresse d'une page dans le cadre courant (espace ou projet) */
  pagePath: (pageId: string) => string
  /** Adresse de la racine de l'espace dans le cadre courant */
  rootPath: string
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

/** Propriétés de la barre fine d'une page ou d'un dossier */
export type PageSlimBarProps = {
  space: SpaceView
  page: PageView
  access: PageAccess
  pagePath: (pageId: string) => string
  rootPath: string
  users: readonly CollabUser[]
  /** État de la connexion ; nul quand la page n'est pas co-éditée (archivée, dossier) */
  status: CollabStatus | null
  readOnly: boolean
  actions: ReactNode
  /** Bouton qui ouvre ou ferme le panneau latéral ; absent pour un dossier */
  panelToggle?: ReactNode
}

/** Propriétés du chemin des ancêtres dans la barre fine */
export type PageSlimPathProps = {
  space: SpaceView
  page: PageView
  pagePath: (pageId: string) => string
  rootPath: string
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
  /** Copie la page à côté de l'original */
  onDuplicate: () => void
  onArchive: () => void
  /** Change le genre de la page : page vide vers dossier, dossier vers page */
  onConvert: () => void
  /** Ouvre l'import de fichiers Markdown sous la page */
  onImport: () => void
}

/** Propriétés des bandeaux d'état au-dessus de l'éditeur */
export type PageBannersProps = {
  page: PageView
  access: PageAccess
  status: CollabStatus
  readOnly: boolean
  downgraded: boolean
  /** Nombre de reprises de version signalées par le serveur ; un avis bref s'affiche à chacune */
  restored: number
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

/** Propriétés du menu d'actions d'une page avec ses boîtes */
export type PageActionsProps = {
  space: SpaceView
  page: PageView
  access: PageAccess
  pagePath: (pageId: string) => string
  rootPath: string
}

/** Propriétés du panneau latéral d'une page */
export type PageSidePanelProps = PageSectionsProps & {
  /** Vrai quand le panneau est ouvert */
  opened: boolean
  onClose: () => void
}

/** Propriétés d'un dossier ouvert */
export type FolderViewProps = {
  space: SpaceView
  page: PageView
  pagePath: (pageId: string) => string
  rootPath: string
}

/** Propriétés de la liste du contenu d'un dossier ou de la racine d'un espace */
export type ListingTableProps = {
  space: SpaceView
  /** Dossier listé ; nul pour la racine de l'espace */
  folderId: string | null
  pagePath: (pageId: string) => string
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
