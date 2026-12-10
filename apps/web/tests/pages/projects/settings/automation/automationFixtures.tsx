import { Route, Routes } from 'react-router'

import { ProjectPage } from '@/pages/projects/ProjectPage'
import { ProjectAutomationTab } from '@/pages/projects/settings/automation/ProjectAutomationTab'
import { mockApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

export const PROJECT = {
  id: 'p1',
  key: 'ALP',
  name: 'Refonte du portail',
  description: '',
  category: null,
  lead: null,
  archivedAt: null,
  createdAt: '2026-04-02T09:00:00.000Z',
  sprintsEnabled: false,
  permissions: ['project.read', 'issue.create', 'project.automation.manage'],
}

const type = (id: string, name: string, position: number): Record<string, unknown> => ({
  id,
  name,
  icon: 'bug',
  color: 'red',
  isEpic: false,
  isSubtask: false,
  position,
  issueCount: 0,
})

const status = (
  id: string,
  name: string,
  category: string,
  position: number,
): Record<string, unknown> => ({
  id,
  name,
  category,
  position,
  issueCount: 0,
  wipLimit: null,
})

export const WORKFLOW = {
  types: [
    type('00000000-0000-4000-8000-0000000000b1', 'Bug', 0),
    type('00000000-0000-4000-8000-0000000000b2', 'Tâche', 1),
  ],
  statuses: [
    status('00000000-0000-4000-8000-0000000000a1', 'À faire', 'todo', 0),
    status('00000000-0000-4000-8000-0000000000a2', 'En cours', 'in_progress', 1),
    status('00000000-0000-4000-8000-0000000000a3', 'Terminé', 'done', 2),
  ],
  transitions: [],
  wipLimitsBlocking: false,
  autoArchiveDays: null,
}

export const ADA = {
  id: '00000000-0000-4000-8000-0000000000c1',
  displayName: 'Ada Lovelace',
  avatar: null,
  kind: 'person',
}

export const rule = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'r1',
  name: 'Livrer',
  enabled: true,
  position: 0,
  trigger: {
    type: 'issue.transitioned',
    toStatusId: '00000000-0000-4000-8000-0000000000a3',
    toCategory: null,
  },
  conditions: {},
  actions: [
    { type: 'assign', to: 'nobody', userId: null },
    { type: 'label.add', label: 'livré' },
  ],
  problems: [],
  lastRun: null,
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
  ...over,
})

/** Monte l'onglet sous la page du projet, avec l'API simulée ; `routes` complète ou remplace les réponses. */
export const renderAutomationTab = (
  routes: Record<string, MockHandler> = {},
  rules: unknown[] = [rule()],
  permissions: string[] = PROJECT.permissions,
): ReturnType<typeof mockApi> => {
  const fetchMock = mockApi({
    'GET /api/projects/p1': () => ({ body: { ...PROJECT, permissions } }),
    'GET /api/projects/p1/automation-rules': () => ({ body: { rules } }),
    'GET /api/projects/p1/workflow': () => ({ body: WORKFLOW }),
    'GET /api/projects/p1/people': () => ({ body: { people: [ADA] } }),
    ...routes,
  })
  renderWithProviders(
    <Routes>
      <Route
        path="/projets/:projectId"
        element={<ProjectPage />}
      >
        <Route
          index
          element={<p>Entrée du projet</p>}
        />
        <Route
          path="automatisation"
          element={<ProjectAutomationTab />}
        />
      </Route>
    </Routes>,
    '/projets/p1/automatisation',
  )

  return fetchMock
}
