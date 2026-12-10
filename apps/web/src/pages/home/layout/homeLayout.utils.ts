// -- Imports bibliothèques --
import {
  DEFAULT_HOME_LAYOUT,
  HOME_FILTER_BLOCKS_MAX,
  homeBlockKey,
  type HomeBlockRef,
  type HomeBlockType,
  type HomeLayout,
} from '@jalon/shared'

// -- Imports internes --
import type { BlockPosition, MoveDirection } from '@/pages/home/layout/layout.types'

type Columns = [HomeBlockRef[], HomeBlockRef[]]

const columnsOf = (layout: HomeLayout): Columns => [[...layout.columns[0]], [...layout.columns[1]]]

const withColumns = (columns: Columns): HomeLayout => ({ v: 1, columns })

/** Place d'un bloc dans la disposition ; nulle quand il n'y figure pas. */
export const positionOf = (layout: HomeLayout, key: string): BlockPosition | null => {
  for (const column of [0, 1] as const) {
    const index: number = layout.columns[column].findIndex(
      (ref: HomeBlockRef): boolean => homeBlockKey(ref) === key,
    )
    if (index >= 0) {
      return { column, index, count: layout.columns[column].length }
    }
  }

  return null
}

/**
 * Monte ou descend un bloc d'un rang. Sur deux colonnes il reste dans la sienne ; en une colonne (`stacked`), l'ordre
 * est la première colonne puis la seconde, et un bloc change de colonne quand il franchit leur jonction.
 */
export const moveBlock = (
  layout: HomeLayout,
  key: string,
  direction: MoveDirection,
  stacked: boolean = false,
): HomeLayout => {
  const at: BlockPosition | null = positionOf(layout, key)
  if (at === null) {
    return layout
  }
  const columns: Columns = columnsOf(layout)
  const column: HomeBlockRef[] = columns[at.column]
  const target: number = direction === 'up' ? at.index - 1 : at.index + 1
  if (target >= 0 && target < column.length) {
    const [ref] = column.splice(at.index, 1) as [HomeBlockRef]
    column.splice(target, 0, ref)

    return withColumns(columns)
  }
  const other: HomeBlockRef[] = columns[at.column === 0 ? 1 : 0]
  if (!stacked || (direction === 'up') === (at.column === 0) || other.length === 0) {
    return layout
  }
  // À la jonction, le bloc passe de l'autre côté de son voisin : après le premier de la seconde colonne, ou avant
  // le dernier de la première.
  const [ref] = column.splice(at.index, 1) as [HomeBlockRef]
  other.splice(direction === 'down' ? 1 : other.length - 1, 0, ref)

  return withColumns(columns)
}

/** Vrai quand le bloc peut aller dans cette direction. */
export const canMove = (
  layout: HomeLayout,
  key: string,
  direction: MoveDirection,
  stacked: boolean = false,
): boolean => moveBlock(layout, key, direction, stacked) !== layout

/**
 * Pose un bloc au rang `index` de `column` (à la fin au-delà) : ce que fait un dépôt au glisser-déposer, où le bloc
 * prend la place de celui sur lequel il tombe. Rend la même disposition quand rien ne change.
 */
export const placeBlock = (
  layout: HomeLayout,
  key: string,
  column: 0 | 1,
  index: number,
): HomeLayout => {
  const at: BlockPosition | null = positionOf(layout, key)
  if (at === null) {
    return layout
  }
  const columns: Columns = columnsOf(layout)
  const [ref] = columns[at.column].splice(at.index, 1) as [HomeBlockRef]
  columns[column].splice(Math.min(index, columns[column].length), 0, ref)
  const next: HomeLayout = withColumns(columns)

  return JSON.stringify(next) === JSON.stringify(layout) ? layout : next
}

/** Passe un bloc dans l'autre colonne, au même rang quand elle en a assez, sinon à la fin. */
export const moveToOtherColumn = (layout: HomeLayout, key: string): HomeLayout => {
  const at: BlockPosition | null = positionOf(layout, key)
  if (at === null) {
    return layout
  }
  const columns: Columns = columnsOf(layout)
  const [ref] = columns[at.column].splice(at.index, 1) as [HomeBlockRef]
  const other: HomeBlockRef[] = columns[at.column === 0 ? 1 : 0]
  other.splice(Math.min(at.index, other.length), 0, ref)

  return withColumns(columns)
}

/** Retire un bloc de la disposition ; un bloc intégré revient dans « Ajouter un bloc ». */
export const hideBlock = (layout: HomeLayout, key: string): HomeLayout =>
  withColumns([
    layout.columns[0].filter((ref: HomeBlockRef): boolean => homeBlockKey(ref) !== key),
    layout.columns[1].filter((ref: HomeBlockRef): boolean => homeBlockKey(ref) !== key),
  ])

/** Ajoute un bloc en tête de la première colonne ; un bloc déjà placé ou un filtre de trop ne change rien. */
export const addBlock = (layout: HomeLayout, ref: HomeBlockRef): HomeLayout => {
  if (positionOf(layout, homeBlockKey(ref)) !== null) {
    return layout
  }
  if (ref.type === 'filter' && filterBlockCount(layout) >= HOME_FILTER_BLOCKS_MAX) {
    return layout
  }

  return withColumns([[ref, ...layout.columns[0]], [...layout.columns[1]]])
}

export const filterBlockCount = (layout: HomeLayout): number =>
  layout.columns.flat().filter((ref: HomeBlockRef): boolean => ref.type === 'filter').length

/** Blocs intégrés absents de la disposition, que l'on peut ajouter : les échéances d'abord. */
export const hiddenBlocks = (
  layout: HomeLayout,
  known: readonly HomeBlockType[],
): HomeBlockType[] => {
  const placed: Set<string> = new Set(layout.columns.flat().map(homeBlockKey))
  const hidden: HomeBlockType[] = known.filter((type: HomeBlockType): boolean => !placed.has(type))

  return [
    ...hidden.filter((type: HomeBlockType): boolean => type === 'due'),
    ...hidden.filter((type: HomeBlockType): boolean => type !== 'due'),
  ]
}

/** Garde les blocs que l'interface sait afficher : les blocs intégrés connus et les filtres. */
export const normaliseLayout = (
  layout: HomeLayout,
  known: readonly HomeBlockType[],
): HomeLayout => {
  const keep = (ref: HomeBlockRef): boolean => ref.type === 'filter' || known.includes(ref.type)

  return withColumns([layout.columns[0].filter(keep), layout.columns[1].filter(keep)])
}

/** Vrai quand la disposition est celle d'origine : l'enregistrer revient à la rétablir. */
export const isDefaultLayout = (layout: HomeLayout): boolean =>
  JSON.stringify(layout) === JSON.stringify(DEFAULT_HOME_LAYOUT)
