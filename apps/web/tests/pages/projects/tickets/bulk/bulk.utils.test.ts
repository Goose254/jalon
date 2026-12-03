import { describe, expect, it } from 'vitest'

import { buildAction, EMPTY_FORM, namesOf } from '@/pages/projects/tickets/bulk/bulk.utils'

describe('noms d étiquettes', () => {
  it('rogne, écarte les vides et les doublons à la casse près', () => {
    expect(namesOf(' front, API ,, api ,Front, urgent ')).toEqual(['front', 'API', 'urgent'])
    expect(namesOf('')).toEqual([])
  })
})

describe('archivage en lot', () => {
  it('archive et restaure sans saisie', () => {
    expect(buildAction('archive', EMPTY_FORM)).toEqual({ kind: 'archive' })
    expect(buildAction('restore', EMPTY_FORM)).toEqual({ kind: 'restore' })
  })
})

describe('corps d une action en lot', () => {
  it('exige un choix pour le statut et la priorité, pas pour le responsable, le sprint ou la version', () => {
    expect(buildAction('status', EMPTY_FORM)).toBeNull()
    expect(buildAction('priority', EMPTY_FORM)).toBeNull()
    expect(buildAction('assignee', EMPTY_FORM)).toEqual({ kind: 'assignee', assigneeId: null })
    expect(buildAction('sprint', { ...EMPTY_FORM, value: 's1' })).toEqual({
      kind: 'sprint',
      sprintId: 's1',
    })
    expect(buildAction('version', EMPTY_FORM)).toEqual({ kind: 'version', versionId: null })
    expect(buildAction('epic', { ...EMPTY_FORM, value: 'e' })).toEqual({
      kind: 'epic',
      epicId: 'e',
    })
  })

  it('porte la confirmation des sous-tâches avec le statut, et les étiquettes à ajouter et retirer', () => {
    expect(buildAction('status', { ...EMPTY_FORM, value: 's', confirmSubtasks: true })).toEqual({
      kind: 'status',
      statusId: 's',
      confirmSubtasks: true,
    })
    expect(buildAction('status', { ...EMPTY_FORM, value: 's' })).toEqual({
      kind: 'status',
      statusId: 's',
    })
    expect(buildAction('labels', { ...EMPTY_FORM, add: 'a, b', remove: 'c' })).toEqual({
      kind: 'labels',
      add: ['a', 'b'],
      remove: ['c'],
    })
    expect(buildAction('labels', EMPTY_FORM)).toBeNull()
  })

  it('suivre, ne plus suivre et supprimer n ont pas de paramètre', () => {
    expect(buildAction('watch', EMPTY_FORM)).toEqual({ kind: 'watch' })
    expect(buildAction('unwatch', EMPTY_FORM)).toEqual({ kind: 'unwatch' })
    expect(buildAction('delete', EMPTY_FORM)).toEqual({ kind: 'delete' })
  })
})
