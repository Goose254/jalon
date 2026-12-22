import { Route, Routes } from 'react-router'

import { ProjectPage } from '@/pages/projects/ProjectPage'
import { ProjectRecurrencesTab } from '@/pages/projects/settings/recurrences/ProjectRecurrencesTab'
import {
  ADA,
  PROJECT,
  WORKFLOW,
} from '@tests/pages/projects/settings/automation/automationFixtures'
import { mockApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

export const TYPE_ID = '00000000-0000-4000-8000-0000000000b1'

export const recurrence = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'r1',
  name: 'Sauvegarde',
  enabled: true,
  typeId: TYPE_ID,
  title: 'Vérifier la sauvegarde du {date}',
  description: null,
  priority: 'high',
  labels: ['ops'],
  assignee: { to: 'user', userId: ADA.id },
  assigneeUser: { ...ADA, avatar: { kind: 'initials' } },
  dueDays: 2,
  schedule: {
    frequency: { kind: 'weekly', every: 1, weekdays: [1] },
    hour: 9,
    timeZone: 'Europe/Paris',
    startDate: '2026-12-01',
    end: { kind: 'never' },
  },
  waitForPrevious: false,
  nextRunAt: '2026-12-28T08:00:00.000Z',
  occurrences: 3,
  pausedAt: null,
  problems: [],
  lastRun: null,
  ...over,
})

/** Monte l'onglet sous la page du projet, avec l'API simulée ; `routes` complète ou remplace les réponses. */
export const renderRecurrencesTab = (
  routes: Record<string, MockHandler> = {},
  recurrences: unknown[] = [recurrence()],
  permissions: string[] = ['project.read', 'issue.create', 'project.recurrence.manage'],
): ReturnType<typeof mockApi> => {
  const fetchMock = mockApi({
    'GET /api/projects/p1': () => ({ body: { ...PROJECT, permissions } }),
    'GET /api/projects/p1/recurrences': () => ({ body: { recurrences } }),
    'GET /api/projects/p1/issue-templates': () => ({ body: { templates: [] } }),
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
          path="recurrences"
          element={<ProjectRecurrencesTab />}
        />
      </Route>
    </Routes>,
    '/projets/p1/recurrences',
  )

  return fetchMock
}
