// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { UserRef } from '../identity/user-ref.js'

/** Un nœud de l'arbre : de quoi l'afficher, sans le contenu. Les restrictions comprennent celles des ancêtres. */
export type PageNode = {
  id: string
  parentId: string | null
  title: string
  rank: string
  viewRestricted: boolean
  editRestricted: boolean
}

/** Un nœud de la liste des enfants, avec l'indication qu'il en a lui-même de visibles. */
export type PageChild = PageNode & { hasChildren: boolean }

/** L'arbre d'un espace, à plat, borné ; `truncated` quand des pages visibles n'y figurent pas. */
export type PageTree = { pages: PageNode[]; truncated: boolean }

/** Une page archivée à la racine de ce qui a été archivé ensemble. */
export type ArchivedPage = { id: string; title: string; parentId: string | null; archivedAt: Date }

type PersonRef = UserRef

/** Une page telle que la base la sert. */
export type PageRow = {
  id: string
  spaceId: string
  parentId: string | null
  title: string
  rank: string
  content: unknown
  /** Vrai quand le dernier état collaboratif ne donne pas un document valide : `content` est alors le dernier valide. */
  contentFlagged: boolean
  author: PersonRef | null
  lastEditor: PersonRef | null
  archivedAt: Date | null
  createdAt: Date
  updatedAt: Date
  viewRestricted: boolean
  editRestricted: boolean
}

/** Une page telle que les routes la servent : son espace, son chemin et les clés de l'appelant sur elle. */
export type PageView = PageRow & {
  spaceKey: string
  /** Du plus haut ancêtre au parent ; tous sont lisibles par qui lit la page. */
  ancestors: { id: string; title: string }[]
  permissions: PermissionKey[]
}

export type NewPage = {
  title: string
  parentId: string | null
  authorId: string
}

/** La place voulue parmi les pages sœurs. */
export type PagePlacement = { before: string } | { after: string } | { at: 'top' | 'bottom' }

export type RestrictionKind = 'view' | 'edit'

export type PrincipalRef = { type: 'user' | 'group'; id: string }

/** Un compte ou un groupe de la liste d'une restriction, nommé. */
export type RestrictionPrincipal = {
  type: 'user' | 'group'
  id: string
  name: string
  active: boolean
}

/** Les restrictions d'une page : ses propres listes et les pages dont elle hérite. */
export type PageRestrictions = {
  view: { own: RestrictionPrincipal[] | null; inheritedFrom: { id: string; title: string }[] }
  edit: { own: RestrictionPrincipal[] | null; inheritedFrom: { id: string; title: string }[] }
}
