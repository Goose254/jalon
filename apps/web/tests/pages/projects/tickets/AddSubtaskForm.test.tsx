import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { AddSubtaskForm } from '@/pages/projects/tickets/view/subtasks/AddSubtaskForm'
import type { TicketContext } from '@/pages/projects/tickets/view/view.types'
import { callsTo, mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(restoreApi)

const PARENT = '10000000-0000-4000-8000-000000000001'
const SUBTASK_TYPE = '50000000-0000-4000-8000-000000000009'

const context = (types: unknown[]): TicketContext =>
  ({
    project: { id: 'p1', key: 'ALP', permissions: ['issue.create'], archivedAt: null },
    issue: { id: PARENT, key: 'ALP-1' },
    workflow: { types, statuses: [], transitions: [] },
    people: [{ id: 'u1', displayName: 'Sam Durand' }],
  }) as unknown as TicketContext

const CREATED = {
  id: 'i2',
  key: 'ALP-2',
  number: 2,
  projectId: 'p1',
  type: {
    id: SUBTASK_TYPE,
    name: 'Sous-tâche',
    icon: 'subtask',
    color: 'grey',
    isEpic: false,
    isSubtask: true,
  },
  status: { id: 's', name: 'À faire', category: 'todo' },
  priority: 'medium',
  title: 'Écrire',
  description: null,
  reporter: null,
  assignee: null,
  parent: { id: PARENT, key: 'ALP-1', number: 1, title: 'Parent' },
  dueDate: null,
  startDate: null,
  rank: 'a',
  points: null,
  sprint: null,
  fixVersion: null,
  labels: [],
  custom: {},
  version: 1,
  createdAt: '2026-11-17T09:00:00.000Z',
  updatedAt: '2026-11-17T09:00:00.000Z',
  childCount: 0,
  commentCount: 0,
  attachmentCount: 0,
  linkCount: 0,
  watcherCount: 0,
  watching: false,
  archivedAt: null,
  archivedBy: null,
}

describe('ajout rapide d une sous-tâche', () => {
  it('Entrée ajoute la sous-tâche sous le ticket, vide le champ et annonce la clé', async () => {
    const fetchMock = mockApi({
      'POST /api/projects/p1/issues': () => ({ status: 201, body: CREATED }),
    })
    renderWithProviders(
      <AddSubtaskForm
        context={context([
          {
            id: SUBTASK_TYPE,
            name: 'Sous-tâche',
            icon: 'subtask',
            color: 'grey',
            isEpic: false,
            isSubtask: true,
            position: 1,
            issueCount: 0,
          },
        ])}
      />,
    )
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Titre de la sous-tâche'), 'Écrire{Enter}')

    await waitFor(() => expect(screen.getByLabelText('Titre de la sous-tâche')).toHaveValue(''))
    expect(callsTo(fetchMock, 'POST /api/projects/p1/issues')).toHaveLength(1)
    const body = JSON.parse(
      (fetchMock.mock.calls as [string, RequestInit][]).find(
        ([, init]) => init?.method === 'POST',
      )![1].body as string,
    )
    expect(body).toEqual({ typeId: SUBTASK_TYPE, title: 'Écrire', parentId: PARENT })
    expect(await screen.findByText('Sous-tâche ALP-2 ajoutée.')).toBeInTheDocument()
  })

  it('n affiche rien quand le projet n a pas de type de sous-tâche', () => {
    mockApi({})
    renderWithProviders(
      <AddSubtaskForm
        context={context([
          {
            id: 't',
            name: 'Tâche',
            icon: 'task',
            color: 'blue',
            isEpic: false,
            isSubtask: false,
            position: 1,
            issueCount: 0,
          },
        ])}
      />,
    )

    expect(screen.queryByLabelText('Titre de la sous-tâche')).toBeNull()
  })
})
