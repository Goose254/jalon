// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

/** Types de lien stockés : le sens se lit du côté `source` vers le côté `target`. */
export const LINK_TYPES = ['blocks', 'relates', 'duplicates', 'clones'] as const

export type LinkType = (typeof LINK_TYPES)[number]

/** Le lien vu d'un de ses deux tickets : `blocks` du côté source, `blocked_by` du côté cible, etc. */
export type LinkRelation =
  'blocks' | 'blocked_by' | 'relates' | 'duplicates' | 'duplicated_by' | 'clones' | 'cloned_by'

/** L'autre ticket d'un lien : ses champs seulement quand l'appelant lit son projet, rien d'autre sinon. */
export type LinkedIssue =
  | {
      visible: true
      key: string
      title: string
      projectId: string
      number: number
      status: { id: string; name: string; category: IssueStatusCategory }
    }
  | { visible: false }

export type LinkView = {
  id: string
  type: LinkType
  relation: LinkRelation
  issue: LinkedIssue
  createdAt: Date
}

/** Un ticket tel qu'un lien le désigne. */
export type LinkEnd = {
  id: string
  number: number
  title: string
  projectId: string
  project: { key: string }
  status: { id: string; name: string; category: IssueStatusCategory }
}

/** Une ligne de lien avec ses deux tickets, avant le calcul de la visibilité. */
export type LinkRow = {
  id: string
  type: LinkType
  sourceId: string
  targetId: string
  createdAt: Date
  source: LinkEnd
  target: LinkEnd
}
