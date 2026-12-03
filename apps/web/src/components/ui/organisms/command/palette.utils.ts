// -- Imports internes --
import type { PaletteItem } from '@/components/ui/organisms/types/command.types'

/** Texte sans accent ni casse : « Éléphant » et « elephant » se rencontrent. */
export const normalize = (text: string): string =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Vrai quand chaque mot de la saisie figure dans le libellé, la précision ou les mots-clés de l'élément. */
export const matches = (item: PaletteItem, query: string): boolean => {
  const words: string[] = normalize(query)
    .split(/\s+/)
    .filter((word: string): boolean => word !== '')
  const haystack: string = normalize(`${item.label} ${item.hint ?? ''} ${item.keywords ?? ''}`)

  return words.every((word: string): boolean => haystack.includes(word))
}

/** Rang de chaque rubrique dans la liste, d'abord celle qui compte le plus pour la saisie en cours. */
export const GROUP_ORDER: Record<PaletteItem['group'], number> = {
  recent: 0,
  action: 1,
  choice: 2,
  section: 3,
  project: 4,
  ticket: 5,
  page: 6,
}

type Ranked = { item: PaletteItem; index: number }

/** Les éléments rangés par rubrique, l'ordre d'arrivée gardé à l'intérieur de chacune. */
export const arrange = (items: readonly PaletteItem[]): PaletteItem[] =>
  items
    .map((item: PaletteItem, index: number): Ranked => ({ item, index }))
    .sort(
      (a: Ranked, b: Ranked): number =>
        GROUP_ORDER[a.item.group] - GROUP_ORDER[b.item.group] || a.index - b.index,
    )
    .map((ranked: Ranked): PaletteItem => ranked.item)
