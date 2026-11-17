import type { IssueStatusCategory } from '@jalon/shared'

/** Un passage du texte en clair qui correspond à la recherche, en positions de caractères (`start` inclus, `end` exclu). */
export type MatchRange = { start: number; end: number }

/** Un extrait en texte brut : à afficher tel quel, jamais comme du balisage. */
export type Excerpt = { text: string; matches: MatchRange[] }

export type SearchHit = {
  key: string
  number: number
  projectId: string
  title: string
  /** Passages du titre qui correspondent. */
  titleMatches: MatchRange[]
  status: { name: string; category: IssueStatusCategory }
  /** Extrait de la description ou des commentaires ; `null` quand seul le titre correspond. */
  excerpt: Excerpt | null
}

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
}
