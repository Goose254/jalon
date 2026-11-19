// -- Imports bibliothèques --
import { matchPath, useLocation } from 'react-router'

// -- Imports internes --
import { ROUTES } from '@/router/constants'

/** Où se trouve la personne dans les documents : un espace autonome ou la base de connaissances d'un projet. */
export type DocumentsRoute =
  | { kind: 'space'; spaceKey: string; pageId: string | null }
  | { kind: 'project'; projectId: string; pageId: string | null }

/** Les adresses qui affichent l'arbre des pages ; les réglages d'un espace n'en font pas partie. */
const PATTERNS: readonly { pattern: string; kind: DocumentsRoute['kind'] }[] = [
  { pattern: ROUTES.spacePage, kind: 'space' },
  { pattern: ROUTES.space, kind: 'space' },
  { pattern: ROUTES.projectDocumentPage, kind: 'project' },
  { pattern: ROUTES.projectDocuments, kind: 'project' },
]

/** Lit l'adresse : `null` hors des documents. */
export const documentsRouteOf = (pathname: string): DocumentsRoute | null => {
  for (const { pattern, kind } of PATTERNS) {
    const match = matchPath({ path: pattern, end: true }, pathname)
    if (match !== null) {
      const params: Record<string, string | undefined> = match.params
      const pageId: string | null = params['pageId'] ?? null

      return kind === 'space'
        ? { kind, spaceKey: decodeURIComponent(params['spaceKey'] ?? ''), pageId }
        : { kind, projectId: params['projectId'] ?? '', pageId }
    }
  }

  return null
}

/** La position de la personne dans les documents d'après l'adresse courante. */
export const useDocumentsRoute = (): DocumentsRoute | null =>
  documentsRouteOf(useLocation().pathname)
