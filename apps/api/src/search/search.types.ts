import type { IssueStatusCategory, PageIcon, PageIconColor, PageKind } from '@jalon/shared'

/** Un passage du texte en clair qui correspond à la recherche, en positions de caractères (`start` inclus, `end` exclu). */
export type MatchRange = { start: number; end: number }

/** Un extrait en texte brut : à afficher tel quel, jamais comme du balisage. */
export type Excerpt = { text: string; matches: MatchRange[] }

/** Un ticket trouvé. */
export type IssueSearchHit = {
  kind: 'issue'
  key: string
  number: number
  projectId: string
  title: string
  /** Passages du titre qui correspondent. */
  titleMatches: MatchRange[]
  status: { name: string; category: IssueStatusCategory }
  /** Extrait de la description ou des commentaires ; `null` quand seul le titre correspond. */
  excerpt: Excerpt | null
  /** Vrai pour un ticket archivé : il reste trouvable, marqué comme tel. */
  archived: boolean
}

/** Une page trouvée : jamais une page que l'appelant ne lit pas. */
export type PageSearchHit = {
  kind: 'page'
  id: string
  title: string
  /** `folder` quand le titre d'un dossier correspond : un dossier n'a pas de texte. */
  pageKind: PageKind
  icon: PageIcon | null
  iconColor: PageIconColor | null
  titleMatches: MatchRange[]
  spaceId: string
  spaceKey: string
  /** Extrait du texte ou des commentaires ; `null` quand seul le titre correspond. */
  excerpt: Excerpt | null
}

export type SearchHit = IssueSearchHit | PageSearchHit

/** Les genres de résultats que la recherche peut servir. */
export type SearchKind = 'issue' | 'page' | 'all'

/** Ligne brute d'une recherche : les textes portent des repères de surlignage que `excerpt.ts` retire. */
export type SearchRow = {
  id: string
  projectKey: string
  number: number
  projectId: string
  title: string
  statusName: string
  statusCategory: IssueStatusCategory
  titleMarked: string
  bodyMarked: string
  archived: boolean
  /** Pertinence, pour classer ensemble des tickets et des pages ; infinie pour un ticket désigné par sa clé, qui passe en tête. */
  rank: number
}

/** Ligne brute d'une recherche de pages. */
export type PageSearchRow = {
  id: string
  title: string
  pageKind: PageKind
  icon: PageIcon | null
  iconColor: PageIconColor | null
  spaceId: string
  spaceKey: string
  titleMarked: string
  bodyMarked: string
  rank: number
}
