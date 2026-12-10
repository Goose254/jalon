import { DEFAULT_HOME_LAYOUT } from '@jalon/shared'

import type { Home, HomeFilterBlock, HomeIssue } from '@/types/overview/home.types'

/** Un ticket assigné des essais de l'accueil. */
export const homeIssue = (number: number, overrides: Partial<HomeIssue> = {}): HomeIssue => ({
  id: `i${number}`,
  key: `JAL-${number}`,
  number,
  title: `Ticket ${number}`,
  priority: 'medium',
  status: { id: 's1', name: 'À faire', category: 'todo' },
  dueDate: null,
  overdue: false,
  projectId: 'p1',
  projectKey: 'JAL',
  projectName: 'Jalon',
  ...overrides,
})

/** Un bloc de filtre enregistré servi par l'accueil. */
export const homeFilterBlock = (overrides: Partial<HomeFilterBlock> = {}): HomeFilterBlock => ({
  id: '00000000-0000-7000-8000-000000000001',
  name: 'Urgents',
  projectId: 'p1',
  query: { priority: ['high'] },
  total: 7,
  issues: [
    {
      id: 'i9',
      key: 'JAL-9',
      number: 9,
      title: 'Panne du serveur',
      projectId: 'p1',
      status: { id: 's2', name: 'En cours', category: 'in_progress' },
    },
  ],
  ...overrides,
})

/** L'accueil vide d'une personne qui n'a pas choisi sa disposition. */
export const emptyHome = (overrides: Partial<Home> = {}): Home => ({
  since: null,
  assigned: { total: 0, issues: [] },
  notifications: { unread: 0, pageMentions: 0, items: [] },
  watched: { total: 0, issues: [] },
  sprints: [],
  pages: { edited: [], starred: [] },
  recents: [],
  layout: DEFAULT_HOME_LAYOUT,
  customised: false,
  due: null,
  filters: [],
  ...overrides,
})
