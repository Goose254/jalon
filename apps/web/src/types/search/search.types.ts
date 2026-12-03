// -- Imports bibliothèques --
import type { IssueStatusCategory, PageIcon, PageIconColor, PageKind } from '@jalon/shared'

/** Passage d'un texte qui correspond à la recherche : `start` inclus, `end` exclu */
export type MatchRange = {
  start: number
  end: number
}

/** Ticket trouvé : un ticket lisible */
export type IssueSearchHit = {
  kind: 'issue'
  key: string
  number: number
  projectId: string
  title: string
  titleMatches: MatchRange[]
  status: { name: string; category: IssueStatusCategory }
  /** Extrait en texte brut de la description ou des commentaires ; nul quand seul le titre correspond */
  excerpt: { text: string; matches: MatchRange[] } | null
  /** Vrai pour un ticket archivé : il reste trouvable, marqué comme tel */
  archived: boolean
}

/** Page trouvée : une page d'un espace lisible */
export type PageSearchHit = {
  kind: 'page'
  id: string
  title: string
  /** `folder` pour un dossier trouvé par son titre */
  pageKind: PageKind
  icon: PageIcon | null
  iconColor: PageIconColor | null
  titleMatches: MatchRange[]
  spaceId: string
  /** Clé de l'espace, pour l'ouvrir */
  spaceKey: string
  /** Extrait du texte ou des commentaires ; nul quand seul le titre correspond */
  excerpt: { text: string; matches: MatchRange[] } | null
}

/** Résultat de la recherche : un ticket ou une page lisibles */
export type SearchHit = IssueSearchHit | PageSearchHit
