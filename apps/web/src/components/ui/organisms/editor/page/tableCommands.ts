// -- Imports bibliothèques --
import type { Editor, JSONContent } from '@tiptap/core'
import type { Command } from '@tiptap/pm/state'
import {
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRowBefore,
  deleteColumn,
  deleteRow,
  deleteTable,
  toggleHeaderRow,
} from '@tiptap/pm/tables'

/** Actions sur un tableau, dans l'ordre du menu. */
export const TABLE_ACTIONS = [
  'addRowBefore',
  'addRowAfter',
  'deleteRow',
  'addColumnBefore',
  'addColumnAfter',
  'deleteColumn',
  'toggleHeaderRow',
  'deleteTable',
] as const

export type TableAction = (typeof TABLE_ACTIONS)[number]

const COMMANDS: Record<TableAction, Command> = {
  addRowBefore,
  addRowAfter,
  deleteRow,
  addColumnBefore,
  addColumnAfter,
  deleteColumn,
  toggleHeaderRow,
  deleteTable,
}

/** Dimensions du tableau inséré : une ligne d'en-tête et deux lignes de cellules, sur trois colonnes. */
const NEW_TABLE_COLUMNS: number = 3
const NEW_TABLE_ROWS: number = 3

const cellOf = (type: 'tableHeader' | 'tableCell'): JSONContent => ({
  type,
  content: [{ type: 'paragraph' }],
})

/** Insère un tableau neuf à la sélection. */
export const insertTable = (editor: Editor): void => {
  const row = (type: 'tableHeader' | 'tableCell'): JSONContent => ({
    type: 'tableRow',
    content: Array.from({ length: NEW_TABLE_COLUMNS }, (): JSONContent => cellOf(type)),
  })
  editor
    .chain()
    .focus()
    .insertContent({
      type: 'table',
      content: [
        row('tableHeader'),
        ...Array.from({ length: NEW_TABLE_ROWS - 1 }, (): JSONContent => row('tableCell')),
      ],
    })
    .run()
}

/** Lance une action sur le tableau sous la sélection ; faux quand la sélection n'est pas dans un tableau. */
export const runTableAction = (editor: Editor, action: TableAction): boolean => {
  const done: boolean = COMMANDS[action](editor.state, editor.view.dispatch)
  editor.view.focus()

  return done
}
