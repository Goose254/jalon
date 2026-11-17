// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

/** Passage d'un texte qui correspond à la recherche : `start` inclus, `end` exclu */
export type MatchRange = {
  start: number
  end: number
}

/** Résultat de la recherche : un ticket lisible */
export type SearchHit = {
  key: string
  number: number
  projectId: string
  title: string
  titleMatches: MatchRange[]
  status: { name: string; category: IssueStatusCategory }
  /** Extrait en texte brut de la description ou des commentaires ; nul quand seul le titre correspond */
  excerpt: { text: string; matches: MatchRange[] } | null
}
