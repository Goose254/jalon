import { describe, expect, it } from 'vitest'

import type { CustomFieldView } from '../../../src/fields/fields.types.js'
import {
  BOM,
  csvCell,
  csvLine,
  exportCells,
  exportColumns,
} from '../../../src/issue-actions/export/export-format.js'
import type { IssueView } from '../../../src/issues/issue.types.js'

const field = (key: string, over: Partial<CustomFieldView> = {}): CustomFieldView => ({
  id: key,
  key,
  name: key,
  kind: 'text',
  required: false,
  position: 0,
  typeIds: [],
  archived: false,
  options: [],
  ...over,
})

const issue = {
  key: 'AB-1',
  parent: { id: 'p', key: 'AB-9', number: 9, title: 'Parent' },
  type: { name: 'Tâche' },
  status: { name: 'À faire', category: 'todo' },
  priority: 'high',
  title: 'Titre',
  description: {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Corps' }] }],
  },
  reporter: { displayName: 'Alice' },
  assignee: null,
  labels: ['a', 'b'],
  sprint: { name: 'S1' },
  fixVersion: null,
  points: 2.5,
  startDate: null,
  dueDate: '2027-01-02',
  createdAt: new Date('2027-01-01T10:00:00.000Z'),
  updatedAt: new Date('2027-01-01T11:00:00.000Z'),
  custom: {
    team: 'Alpha',
    level: { id: 'o', label: 'Haut' },
    tags: [
      { id: '1', label: 'x' },
      { id: '2', label: 'y' },
    ],
  },
} as unknown as IssueView

describe('export des tickets', () => {
  it('neutralise une cellule qui commence par =, +, - ou @, puis la protège si besoin', () => {
    expect(csvCell('=1+1')).toBe("'=1+1")
    expect(csvCell('-2')).toBe("'-2")
    expect(csvCell('+x, y')).toBe('"\'+x, y"')
    expect(csvCell('dit "oui"')).toBe('"dit ""oui"""')
    expect(csvCell('ligne\nsuite')).toBe('"ligne\nsuite"')
    expect(csvCell(null)).toBe('')
    expect(csvCell(3)).toBe('3')
  })

  it('une ligne finit par un retour chariot et un saut de ligne', () => {
    expect(csvLine(['a', 'b,c'])).toBe('a,"b,c"\r\n')
    expect(BOM).toBe('﻿')
  })

  it('les colonnes sont les colonnes fixes puis les champs actifs du projet', () => {
    const columns = exportColumns([field('team'), field('old', { archived: true }), field('level')])

    expect(columns.slice(0, 3)).toEqual(['key', 'parent', 'type'])
    expect(columns.slice(-2)).toEqual(['cf.team', 'cf.level'])
    expect(columns).not.toContain('cf.old')
  })

  it('une cellule par colonne, dates en ISO, choix par libellé', () => {
    const fields = [
      field('team'),
      field('level', { kind: 'select' }),
      field('tags', { kind: 'multi_select' }),
    ]

    const cells = exportCells(issue, fields)

    expect(cells).toHaveLength(exportColumns(fields).length)
    expect(cells.slice(0, 7)).toEqual(['AB-1', 'AB-9', 'Tâche', 'À faire', 'todo', 'high', 'Titre'])
    expect(cells[7]).toBe('Corps')
    expect(cells).toContain('2027-01-01T10:00:00.000Z')
    expect(cells.slice(-3)).toEqual(['Alpha', 'Haut', 'x; y'])
  })
})
