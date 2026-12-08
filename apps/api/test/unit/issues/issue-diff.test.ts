import { describe, expect, it } from 'vitest'

import { buildChanges, changedFields, toFields } from '../../../src/issues/issue-diff.js'
import type { UpdateIssueBody } from '../../../src/issues/issue.schemas.js'
import type { IssueView } from '../../../src/issues/issue.types.js'

const current: IssueView = {
  id: 'i1',
  key: 'AB-1',
  number: 1,
  projectId: 'p1',
  type: { id: 't1', name: 'Tâche', icon: 'task', color: 'blue', isEpic: false, isSubtask: false },
  status: { id: 's1', name: 'À faire', category: 'todo' },
  priority: 'medium',
  title: 'Titre',
  description: { type: 'doc' },
  reporter: {
    id: 'u1',
    displayName: 'Une',
    kind: 'person' as const,
    avatar: { kind: 'initials' as const },
  },
  assignee: {
    id: 'u2',
    displayName: 'Deux',
    kind: 'person' as const,
    avatar: { kind: 'initials' as const },
  },
  parent: { id: 'e1', key: 'AB-9', number: 9, title: 'Epic', epicColor: 'ok' },
  dueDate: '2027-01-01',
  startDate: null,
  rank: 'a0',
  points: 5,
  epicColor: null,
  sprint: { id: 'sp1', name: 'Sprint 1', state: 'planned' },
  fixVersion: null,
  labels: ['Front', 'api'],
  custom: {},
  version: 3,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  childCount: 0,
  subtaskCount: 0,
  subtaskDone: 0,
  commentCount: 0,
  attachmentCount: 0,
  linkCount: 0,
  watcherCount: 0,
  watching: false,
  archivedAt: null,
  archivedBy: null,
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

  it('les points, le début, le sprint et la version corrigée sont des champs comme les autres', () => {
    const body: UpdateIssueBody = {
      version: 3,
      points: null,
      startDate: '2027-02-01',
      sprintId: null,
      fixVersionId: 'v1',
    }
    const changed = changedFields(current, body)

    expect(changed).toEqual(['startDate', 'points', 'sprint', 'fixVersion'])
    expect(toFields(body, changed)).toEqual({
      startDate: '2027-02-01',
      points: null,
      sprintId: null,
      fixVersionId: 'v1',
    })
    expect(buildChanges(current, body, { fixVersion: { id: 'v1', name: '1.0' } }, changed)).toEqual(
      [
        { field: 'startDate', before: null, after: '2027-02-01' },
        { field: 'points', before: 5, after: null },
        { field: 'sprint', before: { id: 'sp1', name: 'Sprint 1' }, after: null },
        { field: 'fixVersion', before: null, after: { id: 'v1', name: '1.0' } },
      ],
    )
  })

  it("la couleur d'un epic est un champ comme les autres", () => {
    const body: UpdateIssueBody = { version: 3, epicColor: 'warn' }
    const changed = changedFields(current, body)

    expect(changed).toEqual(['epicColor'])
    expect(toFields(body, changed)).toEqual({ epicColor: 'warn' })
    expect(buildChanges(current, body, {}, changed)).toEqual([
      { field: 'epicColor', before: null, after: 'warn' },
    ])
    expect(changedFields(current, { version: 3, epicColor: null })).toEqual([])
  })

  it('ne retient pas des valeurs inchangées', () => {
    expect(
      changedFields(current, {
        version: 3,
        points: 5,
        sprintId: 'sp1',
        fixVersionId: null,
        startDate: null,
      }),
    ).toEqual([])
  })
})
