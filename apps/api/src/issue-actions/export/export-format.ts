// -- Imports bibliothèques --
import { toPlainText } from '@jalon/editor'
import type { Document } from '@jalon/editor'
import { ISSUE_EXPORT_COLUMNS, neutralizeCell } from '@jalon/shared'

// -- Imports internes --
import type { CustomFieldView } from '../../fields/fields.types.js'
import type { IssueView } from '../../issues/issue.types.js'

/** Marque d'ordre des octets : un tableur reconnaît ainsi l'UTF-8 et garde les accents. */
export const BOM = '﻿'

type Cell = string | number | null

/** Colonnes d'un export : les colonnes fixes, puis `cf.<clé>` pour chaque champ actif du projet. */
export const exportColumns = (fields: readonly CustomFieldView[]): string[] => [
  ...ISSUE_EXPORT_COLUMNS,
  ...fields.filter((field) => !field.archived).map((field) => `cf.${field.key}`),
]

/** Une valeur de champ personnalisé servie, en texte : les choix par libellé, les listes séparées par `; `. */
const customText = (value: unknown): string => {
  if (value === null || value === undefined) {
    return ''
  }
  if (Array.isArray(value)) {
    return value.map(customText).join('; ')
  }
  if (typeof value === 'object' && 'label' in value) {
    return String((value as { label: unknown }).label)
  }

  return String(value)
}

/** Les cellules d'un ticket, dans l'ordre de `exportColumns` ; les dates sont au format ISO. */
export const exportCells = (issue: IssueView, fields: readonly CustomFieldView[]): Cell[] => [
  issue.key,
  issue.parent?.key ?? '',
  issue.type.name,
  issue.status.name,
  issue.status.category,
  issue.priority,
  issue.title,
  issue.description === null ? '' : toPlainText(issue.description as unknown as Document),
  issue.reporter?.displayName ?? '',
  issue.assignee?.displayName ?? '',
  issue.labels.join('; '),
  issue.sprint?.name ?? '',
  issue.fixVersion?.name ?? '',
  issue.points,
  issue.startDate ?? '',
  issue.dueDate ?? '',
  issue.createdAt.toISOString(),
  issue.updatedAt.toISOString(),
  ...fields.filter((field) => !field.archived).map((field) => customText(issue.custom[field.key])),
]

/** Une cellule de CSV : la valeur texte est neutralisée contre les formules, puis guillemets si elle en a besoin. */
export const csvCell = (cell: Cell): string => {
  if (cell === null) {
    return ''
  }
  const text = typeof cell === 'number' ? String(cell) : neutralizeCell(cell)

  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export const csvLine = (cells: readonly Cell[]): string => `${cells.map(csvCell).join(',')}\r\n`

/** Un ticket de l'export JSON : les mêmes colonnes, par nom, avec le statut et le type détaillés. */
export const jsonIssue = (issue: IssueView, fields: readonly CustomFieldView[]): unknown => {
  const cells = exportCells(issue, fields)
  const named = Object.fromEntries(exportColumns(fields).map((name, index) => [name, cells[index]]))

  return named
}
