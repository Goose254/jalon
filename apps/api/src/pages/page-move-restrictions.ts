// -- Imports internes --
import type { MovedRestrictions } from './page-move.repo.js'

/** Les comptes de la liste de chaque page, groupes développés. */
export type RestrictionLists = ReadonlyMap<string, ReadonlySet<string>>

/** Vrai quand un compte figure sur toutes ces listes et lit l'espace de destination. */
const hasReader = async (
  list: readonly string[],
  lists: RestrictionLists,
  reads: (userId: string) => Promise<boolean>,
): Promise<boolean> => {
  const [first, ...rest] = list.map((id) => lists.get(id) ?? new Set<string>())
  for (const userId of first ?? []) {
    if (rest.every((other) => other.has(userId)) && (await reads(userId))) {
      return true
    }
  }

  return false
}

/**
 * Les pages dont une restriction, de lecture ou d'édition, ne liste personne qui lise l'espace de destination (en
 * tenant compte des listes de la nouvelle place, sur lesquelles le compte doit aussi figurer).
 */
export const unreadablePages = async (
  rows: readonly MovedRestrictions[],
  view: RestrictionLists,
  edit: RestrictionLists,
  reads: (userId: string) => Promise<boolean>,
): Promise<string[]> => {
  const offending: string[] = []
  for (const row of rows) {
    for (const [list, lists] of [
      [row.view, view],
      [row.edit, edit],
    ] as const) {
      if (list.length > 0 && !(await hasReader(list, lists, reads))) {
        offending.push(row.pageId)
        break
      }
    }
  }

  return offending
}
