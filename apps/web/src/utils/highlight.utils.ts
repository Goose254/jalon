// -- Imports internes --
import type { MatchRange } from '@/types/search/search.types'

/** Morceau d'un texte, surligné ou non */
export type TextSegment = {
  text: string
  match: boolean
}

/**
 * Coupe un texte brut en morceaux surlignés ou non selon des passages (`start` inclus, `end` exclu). Les passages
 * hors du texte sont ramenés dedans, ceux qui se chevauchent fusionnés, ceux qui sont vides écartés. Le résultat
 * n'est que du texte : c'est à l'appelant de le poser en nœuds de texte, jamais en balisage.
 */
export const highlightSegments = (text: string, matches: readonly MatchRange[]): TextSegment[] => {
  const ranges: MatchRange[] = matches
    .map((range: MatchRange): MatchRange => ({
      start: Math.max(0, Math.min(range.start, text.length)),
      end: Math.max(0, Math.min(range.end, text.length)),
    }))
    .filter((range: MatchRange): boolean => range.end > range.start)
    .sort((a: MatchRange, b: MatchRange): number => a.start - b.start)

  const merged: MatchRange[] = []
  for (const range of ranges) {
    const last: MatchRange | undefined = merged[merged.length - 1]
    if (last !== undefined && range.start <= last.end) {
      last.end = Math.max(last.end, range.end)
    } else {
      merged.push({ ...range })
    }
  }

  const segments: TextSegment[] = []
  let cursor: number = 0
  for (const range of merged) {
    if (range.start > cursor) {
      segments.push({ text: text.slice(cursor, range.start), match: false })
    }
    segments.push({ text: text.slice(range.start, range.end), match: true })
    cursor = range.end
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), match: false })
  }

  return segments
}
