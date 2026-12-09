// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
import type { AvatarRef, PageIcon, PageIconColor, PageKind, PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { ActorKind } from '@/types/shared/actor.types'

/** Espace documentaire : autonome, ou base de connaissances d'un projet (`projectId` renseigné) */
export type SpaceView = {
  id: string
  /** Clé courte et immuable, commune aux projets et aux espaces */
  key: string
  name: string
  description: string
  /** Projet dont l'espace est la base de connaissances ; nul pour un espace autonome */
  projectId: string | null
  /** Date d'archivage ; nulle pour un espace actif */
  archivedAt: string | null
  createdAt: string
  /** Permissions de la personne connectée sur cet espace */
  permissions: readonly PermissionKey[]
}

/** Filtre de la liste des espaces */
export type SpaceStateFilter = 'active' | 'archived' | 'all'

/** Corps de création d'un espace */
export type CreateSpaceInput = {
  key: string
  name: string
  description?: string
}

/** Corps de modification d'un espace */
export type UpdateSpaceInput = {
  name?: string
  description?: string
}

/** Page dans l'arbre : de quoi l'afficher, sans le contenu */
export type PageNode = {
  id: string
  parentId: string | null
  title: string
  /** `folder` pour un dossier : il range d'autres pages et n'a pas de contenu */
  kind: PageKind
  icon: PageIcon | null
  iconColor: PageIconColor | null
  rank: string
  /** Vrai quand la page, ou un ancêtre, limite qui la voit */
  viewRestricted: boolean
  /** Vrai quand la page, ou un ancêtre, limite qui la modifie */
  editRestricted: boolean
}

/** Page d'une liste d'enfants, avec l'indication qu'elle en a elle-même de visibles */
export type PageChild = PageNode & { hasChildren: boolean }

/** Arbre complet d'un espace, à plat */
export type PageTree = {
  pages: PageNode[]
  /** Vrai quand des pages visibles ne figurent pas dans la liste */
  truncated: boolean
}

/** Page archivée à la racine de ce qui a été archivé ensemble */
export type ArchivedPage = {
  id: string
  title: string
  parentId: string | null
  archivedAt: string
}

/** Personne citée sur une page */
export type PersonRef = {
  id: string
  displayName: string
  /** `service_account` pour une application */
  kind?: ActorKind
  /** Avatar du compte ; absent, les initiales */
  avatar?: AvatarRef
}

/** Ancêtre d'une page */
export type PageAncestor = {
  id: string
  title: string
  kind: PageKind
  icon: PageIcon | null
  iconColor: PageIconColor | null
}

/** Page telle que l'API la sert, avec les permissions de la personne connectée sur elle */
export type PageView = {
  id: string
  spaceId: string
  spaceKey: string
  parentId: string | null
  title: string
  kind: PageKind
  icon: PageIcon | null
  iconColor: PageIconColor | null
  rank: string
  /** Contenu enregistré : l'éditeur collaboratif lit le sien depuis la connexion */
  content: unknown
  /** Vrai quand le dernier état collaboratif n'est pas un document valide */
  contentFlagged: boolean
  author: PersonRef | null
  lastEditor: PersonRef | null
  archivedAt: string | null
  createdAt: string
  updatedAt: string
  viewRestricted: boolean
  editRestricted: boolean
  ancestors: PageAncestor[]
  permissions: readonly PermissionKey[]
}

/** Place voulue parmi les pages sœurs */
export type PagePlacement = { before: string } | { after: string } | { at: 'top' | 'bottom' }

/** Corps de création d'une page */
export type CreatePageInput = {
  title: string
  parentId?: string | null
  kind?: PageKind
  icon?: PageIcon | null
  iconColor?: PageIconColor | null
  /** Texte d'un fichier Markdown importé, converti par le serveur en contenu de la page */
  markdown?: string
} & Partial<PagePlacement>

/** Corps de modification d'une page : une clé absente ne change rien, `null` efface l'icône ou la couleur */
export type UpdatePageInput = {
  title?: string
  kind?: PageKind
  icon?: PageIcon | null
  iconColor?: PageIconColor | null
}

/** Ligne de la liste d'un dossier */
export type ListingItem = PageChild & {
  updatedAt: string
  lastEditor: PersonRef | null
}

/** Critère de tri de la liste d'un dossier : la place choisie à la main, le titre ou la dernière modification */
export type ListingSort = 'manual' | 'title' | 'updated'

/** Ordre demandé pour la liste d'un dossier */
export type ListingOrder = { sort: ListingSort; order: 'asc' | 'desc' }

/** Contenu d'un dossier ou racine d'un espace, en liste bornée */
export type PageListing = {
  items: ListingItem[]
  truncated: boolean
}

/** Variables d'un déplacement de page */
export type MovePageInput = {
  pageId: string
  parentId: string | null
  /** Espace de destination ; absent pour un déplacement dans l'espace de la page */
  spaceId?: string
  placement: PagePlacement
  releaseInherited?: boolean
}

/** Variables d'un archivage de page */
export type ArchivePageInput = {
  pageId: string
  withChildren: boolean
}

/** Nature d'une restriction */
export type RestrictionKind = 'view' | 'edit'

/** Compte ou groupe de la liste d'une restriction */
export type RestrictionPrincipal = {
  type: 'user' | 'group'
  id: string
  name: string
  active: boolean
}

/** Restriction d'une page pour une nature : sa propre liste et les pages dont elle hérite */
export type RestrictionSide = {
  own: RestrictionPrincipal[] | null
  inheritedFrom: PageAncestor[]
}

/** Restrictions d'une page */
export type PageRestrictions = {
  view: RestrictionSide
  edit: RestrictionSide
}

/** Compte ou groupe désigné dans une restriction */
export type PrincipalRef = {
  type: 'user' | 'group'
  id: string
}

/** Origine d'une version */
export type VersionOrigin = 'close' | 'idle' | 'manual' | 'restore'

/** Version d'une page, sans son contenu */
export type VersionSummary = {
  id: string
  sequence: number
  label: string | null
  origin: VersionOrigin
  author: PersonRef | null
  contributors: PersonRef[]
  createdAt: string
}

/** Version d'une page avec son contenu */
export type VersionDetail = VersionSummary & { content: unknown }

/** Page de versions, la plus récente d'abord */
export type VersionPage = {
  versions: VersionSummary[]
  nextCursor: string | null
}

/** Résultat de la création d'une version */
export type CreatedVersion = {
  version: VersionSummary
  /** Faux quand rien n'avait changé : le libellé est allé sur la dernière version */
  created: boolean
}

/** Commentaire d'une page */
export type PageComment = {
  id: string
  author: PersonRef | null
  body: Document
  createdAt: string
  editedAt: string | null
  resolved: boolean
  resolvedAt: string | null
  resolvedBy: PersonRef | null
}

/** Page de commentaires */
export type PageCommentPage = {
  comments: PageComment[]
  nextCursor: string | null
}

/** Filtre des commentaires */
export type CommentFilter = 'all' | 'open' | 'resolved'

/** Élément cité ou citant : une page ou un ticket lisibles */
export type ReferenceItem =
  | {
      kind: 'page'
      id: string
      title: string
      pageKind: PageKind
      icon: PageIcon | null
      iconColor: PageIconColor | null
      spaceId: string
      spaceKey: string
    }
  | {
      kind: 'issue'
      id: string
      key: string
      title: string
      projectId: string
      number: number
    }

/** Mention d'une page dans les notifications */
export type PageNotification = {
  id: string
  kind: 'mentioned'
  page: { id: string; title: string; spaceId: string; spaceKey: string }
  actor: PersonRef | null
  createdAt: string
  read: boolean
}

/** Page de notifications de pages */
export type PageNotificationPage = {
  notifications: PageNotification[]
  nextCursor: string | null
  unreadCount: number
}

/** Espace vu par l'administrateur de l'instance */
export type AdminSpace = {
  id: string
  key: string
  name: string
  projectId: string | null
  memberCount: number
  pageCount: number
  archived: boolean
}

/** Page dont la restriction ne laisse plus aucun lecteur */
export type PageOrphan = {
  pageId: string
  spaceId: string
  spaceKey: string
  since: string
}

/** Billet de connexion à la co-édition */
export type CollabTicketResponse = {
  ticket: string
  readOnly: boolean
}

/** Lien explicite d'une page vers une autre page, un dossier ou un ticket */
export type PageRelation = {
  id: string
  note: string
  createdAt: string
  target: ReferenceItem
}

/** Cible d'un nouveau lien : une page ou un dossier par identifiant, un ticket par sa clé */
export type RelationTarget = { kind: 'page'; id: string } | { kind: 'issue'; key: string }
