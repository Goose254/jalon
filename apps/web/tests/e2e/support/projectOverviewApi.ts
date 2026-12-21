import type { Page } from '@playwright/test'

import { PEOPLE, STATUS_IDS } from '@tests/e2e/support/ticketsData'

/** Le jour que le faux serveur donne pour aujourd'hui : les liens des échéances en dépendent. */
export const OVERVIEW_TODAY = '2026-12-10'

/** Un projet sans ticket, sans sprints ni version. */
export const EMPTY_PROJECT_OVERVIEW = {
  today: OVERVIEW_TODAY,
  sprintsEnabled: false,
  statuses: [
    { id: STATUS_IDS.todo, name: 'À faire', category: 'todo', count: 0 },
    { id: STATUS_IDS.doing, name: 'En cours', category: 'in_progress', count: 0 },
    { id: STATUS_IDS.done, name: 'Terminé', category: 'done', count: 0 },
  ],
  categories: { todo: 0, in_progress: 0, done: 0 },
  sprint: null,
  due: { overdue: 0, soon: 0, issues: [] },
  stalled: { days: 14, before: '2026-11-26', count: 0, issues: [] },
  version: null,
  workload: { assignees: [], unassigned: 0, others: 0 },
}

const person = (id: string, displayName: string, color: string) => ({
  id,
  displayName,
  kind: 'person',
  avatar: { kind: 'initials', color },
})

/** Un projet en plein sprint : des statuts remplis, des retards, une version à venir et une charge répartie. */
export const FULL_PROJECT_OVERVIEW = {
  today: OVERVIEW_TODAY,
  sprintsEnabled: true,
  statuses: [
    { id: STATUS_IDS.todo, name: 'À faire', category: 'todo', count: 14 },
    { id: STATUS_IDS.doing, name: 'En cours', category: 'in_progress', count: 9 },
    { id: STATUS_IDS.done, name: 'Terminé', category: 'done', count: 21 },
  ],
  categories: { todo: 14, in_progress: 9, done: 21 },
  sprint: {
    id: 'sp-7',
    name: 'Sprint 7',
    startDate: '2026-12-01',
    endDate: '2026-12-14',
    daysLeft: 4,
    totals: { issues: 12, points: 34, doneIssues: 7, donePoints: 19 },
  },
  due: {
    overdue: 2,
    soon: 4,
    issues: [
      {
        id: 'i3',
        key: 'ALP-3',
        number: 3,
        title: 'Documentation de la passerelle de paiement',
        dueDate: '2026-12-02',
        overdue: true,
        status: { id: STATUS_IDS.todo, name: 'À faire', category: 'todo' },
      },
      {
        id: 'i4',
        key: 'ALP-4',
        number: 4,
        title: "Erreur à l'export",
        dueDate: '2026-12-08',
        overdue: true,
        status: { id: STATUS_IDS.doing, name: 'En cours', category: 'in_progress' },
      },
      {
        id: 'i8',
        key: 'ALP-8',
        number: 8,
        title: 'Recette du parcours de connexion',
        dueDate: '2026-12-10',
        overdue: false,
        status: { id: STATUS_IDS.todo, name: 'À faire', category: 'todo' },
      },
      {
        id: 'i9',
        key: 'ALP-9',
        number: 9,
        title: 'Migration des comptes',
        dueDate: '2026-12-15',
        overdue: false,
        status: { id: STATUS_IDS.doing, name: 'En cours', category: 'in_progress' },
      },
      {
        id: 'i12',
        key: 'ALP-12',
        number: 12,
        title: 'Notes de version',
        dueDate: '2026-12-16',
        overdue: false,
        status: { id: STATUS_IDS.todo, name: 'À faire', category: 'todo' },
      },
    ],
  },
  stalled: {
    days: 14,
    before: '2026-11-26',
    count: 3,
    issues: [
      {
        id: 'i4',
        key: 'ALP-4',
        number: 4,
        title: "Erreur à l'export",
        updatedAt: '2026-11-03T09:12:00.000Z',
        status: { id: STATUS_IDS.doing, name: 'En cours', category: 'in_progress' },
        assignee: 'Sam Durand',
      },
      {
        id: 'i9',
        key: 'ALP-9',
        number: 9,
        title: 'Migration des comptes',
        updatedAt: '2026-11-17T14:40:00.000Z',
        status: { id: STATUS_IDS.doing, name: 'En cours', category: 'in_progress' },
        assignee: null,
      },
      {
        id: 'i15',
        key: 'ALP-15',
        number: 15,
        title: 'Reprise des pièces jointes',
        updatedAt: '2026-11-24T08:05:00.000Z',
        status: { id: STATUS_IDS.doing, name: 'En cours', category: 'in_progress' },
        assignee: 'Sam Durand',
      },
    ],
  },
  version: {
    id: 'v-2',
    name: '2.0',
    releaseDate: '2027-01-15',
    totals: { issues: 18, points: 0, doneIssues: 11, donePoints: 0 },
  },
  workload: {
    assignees: [
      { assignee: person(PEOPLE.sam.id, PEOPLE.sam.displayName, 'ok'), count: 8 },
      { assignee: person(PEOPLE.lea.id, PEOPLE.lea.displayName, 'accent'), count: 6 },
      { assignee: person(PEOPLE.ada.id, PEOPLE.ada.displayName, 'warn'), count: 4 },
      {
        assignee: person('20000000-0000-4000-8000-0000000000b2', 'Bastien Morel-Lefèvre', 'info'),
        count: 2,
      },
    ],
    unassigned: 3,
    others: 0,
  },
}

/** Le tableau de bord en mode flux continu : pas de sprint, le reste comme en plein sprint. */
export const NO_SPRINT_PROJECT_OVERVIEW = {
  ...FULL_PROJECT_OVERVIEW,
  sprintsEnabled: false,
  sprint: null,
}

export type ProjectOverviewApi = { calls: number }

/** Sert le tableau de bord donné, ou une panne quand `status` est une erreur ; compte les appels. */
export const installProjectOverviewApi = async (
  page: Page,
  overview: unknown = FULL_PROJECT_OVERVIEW,
  status: number = 200,
): Promise<ProjectOverviewApi> => {
  const api: ProjectOverviewApi = { calls: 0 }
  await page.route(/\/api\/projects\/[^/]+\/overview$/, (route) => {
    api.calls += 1

    return route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(
        status === 200 ? overview : { statusCode: status, message: 'Erreur du serveur' },
      ),
    })
  })

  return api
}
