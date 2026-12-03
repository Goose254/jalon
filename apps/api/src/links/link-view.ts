// -- Imports bibliothèques --
import { formatIssueKey } from '@jalon/shared'

// -- Imports internes --
import type { LinkEnd, LinkRelation, LinkRow, LinkType, LinkView } from './link.types.js'

/** Le lien vu de `outgoing` (le côté source) ou de l'autre extrémité. */
export const relationOf = (type: LinkType, outgoing: boolean): LinkRelation => {
  switch (type) {
    case 'blocks':
      return outgoing ? 'blocks' : 'blocked_by'
    case 'duplicates':
      return outgoing ? 'duplicates' : 'duplicated_by'
    case 'clones':
      return outgoing ? 'clones' : 'cloned_by'
    case 'relates':
      return 'relates'
  }
}

export const keyOf = (end: LinkEnd): string => formatIssueKey(end.project.key, end.number)

/** L'autre extrémité du lien vue de `issueId`. */
export const otherEnd = (row: LinkRow, issueId: string): LinkEnd =>
  row.sourceId === issueId ? row.target : row.source

/**
 * Le lien tel que le ticket `issueId` le sert. L'autre ticket n'est détaillé que si `readable` dit que son projet est
 * lisible ; sinon il se réduit à `{ visible: false }`, sans clé ni titre.
 */
export const toLinkView = (
  row: LinkRow,
  issueId: string,
  readable: (projectId: string) => boolean,
): LinkView => {
  const other = otherEnd(row, issueId)

  return {
    id: row.id,
    type: row.type,
    relation: relationOf(row.type, row.sourceId === issueId),
    issue: readable(other.projectId)
      ? {
          visible: true,
          key: keyOf(other),
          title: other.title,
          projectId: other.projectId,
          number: other.number,
          status: other.status,
        }
      : { visible: false },
    createdAt: row.createdAt,
  }
}
