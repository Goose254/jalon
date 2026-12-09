// -- Imports bibliothèques --
import type {
  Announcements,
  DragCancelEvent,
  DragEndEvent,
  DragMoveEvent,
  DragStartEvent,
  SensorDescriptor,
  SensorOptions,
} from '@dnd-kit/core'
import type { PageKind } from '@jalon/shared'

// -- Imports internes --
import type { SpaceAccess } from '@/pages/spaces/shared/spaces.shared.types'
import type { MovePageInput, PageChild, PageNode, SpaceView } from '@/types/spaces/spaces.types'

/** Où tombe une page déposée sur une autre : avant, après, ou dedans comme dernière enfant */
export type DropPosition = 'before' | 'inside' | 'after'

/** État d'un glisser-déposer en cours */
export type TreeDragState = {
  activeId: string | null
  overId: string | null
  /** Ligne survolée où le dépôt est refusé (la page elle-même ou l'une de ses descendantes) */
  refusedId: string | null
  position: DropPosition
}

/** Données de l'arbre : tout à plat quand il est petit, par enfants à la demande quand il est trop grand */
export type TreeData = {
  mode: 'full' | 'lazy'
  /** Pages par parent, dans l'ordre des rangs ; vide en mode `lazy` */
  byParent: ReadonlyMap<string | null, readonly PageNode[]>
  /** Pages par identifiant ; vide en mode `lazy` */
  byId: ReadonlyMap<string, PageNode>
  /** Vrai quand la liste complète a été tronquée et ne couvre pas tout l'espace */
  truncated: boolean
  isPending: boolean
  isError: boolean
  error: Error | null
  refetch: () => void
}

/** Ce que les lignes de l'arbre lisent de leur panneau */
export type TreeContextValue = {
  space: SpaceView
  access: SpaceAccess
  data: TreeData
  currentId: string | null
  expanded: ReadonlySet<string>
  toggle: (pageId: string) => void
  pagePath: (pageId: string) => string
  drag: TreeDragState
  /** Page dont le lien reçoit le focus au clavier (une seule à la fois) */
  entryId: string | null
  /** Retient la page dont le lien a le focus */
  setRoving: (pageId: string) => void
  onNewChild: (parentId: string, kind: PageKind) => void
  /** Ouvre l'import de fichiers Markdown sous la page */
  onImport: (parent: PageNode) => void
  onMoveDialog: (page: PageNode) => void
  onShift: (page: PageNode, siblings: readonly PageNode[], direction: -1 | 1) => void
}

/** Propriétés du panneau de l'arbre */
export type PageTreePaneProps = {
  space: SpaceView
  currentId: string | null
  /** Ancêtres de la page courante, pour déplier leur chemin ; vide tant que la page n'est pas lue */
  currentAncestors: readonly string[]
  pagePath: (pageId: string) => string
  /** Adresse de la racine de l'espace dans le cadre courant */
  rootPath: string
  /** Adresse des paramètres de l'espace ; nulle quand l'espace n'en a pas en propre */
  settingsPath: string | null
}

/** Propriétés des actions de création en tête de l'arbre */
export type TreeActionsProps = {
  /** Crée une page ou un dossier à la racine */
  onNew: (kind: PageKind) => void
  /** Ouvre l'import de fichiers Markdown à la racine */
  onImport: () => void
}

/** Propriétés d'un embranchement de l'arbre */
export type TreeBranchProps = {
  parentId: string | null
  depth: number
}

/** Propriétés d'une ligne de l'arbre */
export type TreeRowProps = {
  page: PageChild
  depth: number
  siblings: readonly PageNode[]
}

/** Propriétés de la boîte de création d'une page */
export type NewPageDialogProps = {
  space: SpaceView
  /** Genre de ce qu'on crée : une page ou un dossier */
  kind: PageKind
  /** Parent de la nouvelle page ; nul pour la racine */
  parent: PageNode | null
  opened: boolean
  onClose: () => void
  /** Appelé avec l'identifiant de la page créée */
  onCreated: (pageId: string) => void
}

/** Propriétés de la boîte de déplacement d'une page */
export type MovePageDialogProps = {
  /** Espace de la page déplacée */
  space: SpaceView
  /** Détermine si la page peut quitter son espace : la personne peut la supprimer dans le sien */
  canChangeSpace: boolean
  page: PageNode | null
  data: TreeData
  onClose: () => void
  onMove: (input: MovePageInput) => void
  pending: boolean
  error: Error | null
}

/** Propriétés de la boîte de confirmation d'un déplacement qui lèverait des restrictions */
export type RestrictionLostDialogProps = {
  /** Déplacement demandé ; nul quand la boîte est fermée */
  request: MovePageInput | null
  /** Natures de restriction héritées que le déplacement ferait tomber */
  kinds: readonly string[]
  canRelease: boolean
  pending: boolean
  onConfirm: (request: MovePageInput) => void
  onCancel: () => void
}

/** Propriétés de la liste des pages archivées */
export type ArchivedPagesDialogProps = {
  space: SpaceView
  opened: boolean
  onClose: () => void
}

/** Options du glisser-déposer de l'arbre */
export type UseTreeDndOptions = {
  access: SpaceAccess
  canMove: boolean
  data: TreeData
  onMove: (input: MovePageInput) => void
}

/** Ce que renvoie le hook du glisser-déposer */
export type UseTreeDnd = {
  drag: TreeDragState
  held: PageNode | null
  sensors: SensorDescriptor<SensorOptions>[]
  announcements: Announcements
  onDragStart: (event: DragStartEvent) => void
  onDragMove: (event: DragMoveEvent) => void
  onDragEnd: (event: DragEndEvent) => void
  onDragCancel: (event: DragCancelEvent) => void
}

/** Déplacement d'une page et ses refus */
export type MoveFlow = {
  pending: boolean
  /** Déplacement refusé parce qu'il lèverait des restrictions héritées, en attente de confirmation */
  lost: { request: MovePageInput; kinds: string[] } | null
  /** Autre refus, à expliquer */
  failure: Error | null
  /** Demande le déplacement ; `onDone` est appelé à la réussite */
  request: (request: MovePageInput, onDone?: () => void) => void
  /** Abandonne la confirmation et efface le refus */
  dismiss: () => void
}
