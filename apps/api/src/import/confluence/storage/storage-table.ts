/*
 * Les tableaux du format de stockage. Un tableau dont les dimensions ou les fusions dépassent les bornes du schéma de
 * page est aplati en texte (une ligne par ligne du tableau, cellules séparées par `|`) et compté.
 */

// -- Imports bibliothèques --
import { CELL_SPAN_MAX, TABLE_MAX_COLUMNS, TABLE_MAX_ROWS, toPlainText } from '@jalon/editor'
import type { PageBlockNode, TableCellNode, TableRowNode } from '@jalon/editor'

// -- Imports internes --
import { childrenNamed, isElement } from './storage-tree.js'
import type { XElement } from './storage-tree.js'
import { collapse } from './storage-types.js'
import type { ConvertContext } from './storage-types.js'

type Cell = { node: TableCellNode; text: string; inBounds: boolean }

const span = (value: string | undefined): number | null => {
  if (value === undefined || value === '') {
    return 1
  }
  const number = Number(value)

  return Number.isInteger(number) && number >= 1 && number <= CELL_SPAN_MAX ? number : null
}

/** Les rangées d'un tableau, quel que soit le regroupement (`thead`, `tbody`, `tfoot`) qui les porte. */
const rowsOf = (table: XElement): XElement[] =>
  table.children.flatMap((child) =>
    isElement(child, 'tr')
      ? [child]
      : isElement(child, 'thead', 'tbody', 'tfoot')
        ? childrenNamed(child, 'tr')
        : [],
  )

/** Une cellule en bloc ; `inBounds` est faux quand sa fusion dépasse la borne (le tableau sera aplati). */
const cellOf = (el: XElement, ctx: ConvertContext): Cell => {
  const colspan = span(el.attrs['colspan'])
  const rowspan = span(el.attrs['rowspan'])
  const blocks = ctx.blocks(el.children)
  const content: PageBlockNode[] = blocks.length > 0 ? blocks : [{ type: 'paragraph' }]
  const merged = (colspan ?? 1) > 1 || (rowspan ?? 1) > 1

  return {
    node: {
      type: el.name === 'th' ? 'tableHeader' : 'tableCell',
      ...(merged
        ? {
            attrs: {
              ...((colspan ?? 1) > 1 ? { colspan: colspan as number } : {}),
              ...((rowspan ?? 1) > 1 ? { rowspan: rowspan as number } : {}),
            },
          }
        : {}),
      content,
    },
    text: collapse(toPlainText({ type: 'doc', content })).trim(),
    inBounds: colspan !== null && rowspan !== null,
  }
}

/** Le tableau en blocs : lui-même, ou son texte aplati quand il sort des bornes. */
export const table = (el: XElement, ctx: ConvertContext): PageBlockNode[] => {
  const rows: Cell[][] = rowsOf(el)
    .map((row) =>
      row.children
        .filter((child): child is XElement => isElement(child, 'td', 'th'))
        .map((cell) => cellOf(cell, ctx)),
    )
    .filter((row) => row.length > 0)
  if (rows.length === 0) {
    return []
  }
  const width = (row: Cell[]): number =>
    row.reduce((sum, cell) => sum + (cell.node.attrs?.colspan ?? 1), 0)
  if (
    rows.some((row) => row.some((cell) => !cell.inBounds)) ||
    rows.length > TABLE_MAX_ROWS ||
    rows.some((row) => row.length > TABLE_MAX_COLUMNS || width(row) > TABLE_MAX_COLUMNS)
  ) {
    ctx.notes.add('tables beyond the supported size, flattened to text')

    return rows
      .map((row) =>
        row
          .map((cell) => cell.text)
          .filter((text) => text !== '')
          .join(' | '),
      )
      .filter((text) => text !== '')
      .map((text): PageBlockNode => ({ type: 'paragraph', content: [{ type: 'text', text }] }))
  }

  return [
    {
      type: 'table',
      content: rows.map((row): TableRowNode => ({
        type: 'tableRow',
        content: row.map((cell) => cell.node),
      })),
    },
  ]
}
