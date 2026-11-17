import { describe, expect, it } from 'vitest'

import { buildChanges, changedFields, toFields } from '../../../src/issues/issue-diff.js'
import type { UpdateIssueBody } from '../../../src/issues/issue.schemas.js'
import type { IssueView } from '../../../src/issues/issue.types.js'

const current: IssueView = {
  id: 'i1',
  key: 'AB-1',
  number: 1,
  projectId: 'p1',
  type: { id: 't1', name: 'Tâche', icon: 'task', color: 'blue', isEpic: false },
  status: { id: 's1', name: 'À faire', category: 'todo' },
  priority: 'medium',
  title: 'Titre',
  description: { type: 'doc' },
  reporter: { id: 'u1', displayName: 'Une' },
  assignee: { id: 'u2', displayName: 'Deux' },
  parent: { id: 'e1', key: 'AB-9', number: 9, title: 'Epic' },
  dueDate: '2027-01-01',
  labels: ['Front', 'api'],
  custom: {},
  version: 3,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  childCount: 0,
  commentCount: 0,
  attachmentCount: 0,
  linkCount: 0,
  watcherCount: 0,
  watching: false,
}

describe('différences entre un ticket et une écriture', () => {
  it('ne retient que les champs dont la valeur change, étiquettes à la casse près', () => {
    const body: UpdateIssueBody = {
      version: 3,
      title: 'Titre',
      priority: 'high',
      assigneeId: 'u2',
      parentId: null,
      labels: ['API', 'front'],
      dueDate: '2027-01-01',
      description: { type: 'doc' },
    }

    expect(changedFields(current, body)).toEqual(['priority', 'parent'])
  })

  it('une étiquette de plus ou de moins est un changement', () => {
    expect(changedFields(current, { version: 3, labels: ['front'] })).toEqual(['labels'])
    expect(changedFields(current, { version: 3, labels: ['front', 'api', 'x'] })).toEqual([
      'labels',
    ])
  })

  it('écrit avant et après de chaque champ, la description en entier des deux côtés', () => {
    const body: UpdateIssueBody = {
      version: 3,
      title: 'Nouveau',
      description: null,
      typeId: 't2',
      assigneeId: null,
      parentId: 'e2',
      dueDate: null,
      priority: 'low',
      labels: ['seule'],
    }
    const changed = changedFields(current, body)

    const rows = buildChanges(
      current,
      body,
      { type: { id: 't2', name: 'Bug' }, assignee: null, parent: { id: 'e2', name: 'AB-4' } },
      changed,
    )

    expect(Object.fromEntries(rows.map((row) => [row.field, [row.before, row.after]]))).toEqual({
      title: ['Titre', 'Nouveau'],
      description: [{ type: 'doc' }, null],
      type: [
        { id: 't1', name: 'Tâche' },
        { id: 't2', name: 'Bug' },
      ],
      priority: ['medium', 'low'],
      assignee: [{ id: 'u2', name: 'Deux' }, null],
      parent: [
        { id: 'e1', name: 'AB-9' },
        { id: 'e2', name: 'AB-4' },
      ],
      dueDate: ['2027-01-01', null],
      labels: [['Front', 'api'], ['seule']],
    })
    expect(toFields(body, changed)).toEqual({
      title: 'Nouveau',
      description: null,
      typeId: 't2',
      priority: 'low',
      assigneeId: null,
      parentId: 'e2',
      dueDate: null,
    })
  })
})
