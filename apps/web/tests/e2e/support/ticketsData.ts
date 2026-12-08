/** Données fictives des tickets : un projet, ses types, statuts, champs et quelques tickets. */

export const TYPE_IDS = {
  epic: '50000000-0000-4000-8000-000000000001',
  story: '50000000-0000-4000-8000-000000000002',
  task: '50000000-0000-4000-8000-000000000003',
  bug: '50000000-0000-4000-8000-000000000004',
}

export const STATUS_IDS = {
  todo: '60000000-0000-4000-8000-000000000001',
  doing: '60000000-0000-4000-8000-000000000002',
  done: '60000000-0000-4000-8000-000000000003',
}

export const FIELD_IDS = {
  client: '70000000-0000-4000-8000-000000000001',
  env: '70000000-0000-4000-8000-000000000002',
  estimate: '70000000-0000-4000-8000-000000000003',
}

export const OPTION_IDS = {
  prod: '71000000-0000-4000-8000-000000000001',
  staging: '71000000-0000-4000-8000-000000000002',
}

/** Compte des membres du projet fictif (voir projectsApi) : les ids de `members` y sont ceux de `principalId`. */
export const PEOPLE = {
  ada: { id: '00000000-0000-4000-8000-000000000001', displayName: 'Ada Admin' },
  sam: { id: '20000000-0000-4000-8000-000000000002', displayName: 'Sam Durand' },
  /** N'a accès au projet que par un groupe : absente des membres, présente dans les personnes */
  lea: { id: '20000000-0000-4000-8000-0000000000a1', displayName: 'Léa Bernard' },
}

/** Référence de compte servie par les maquettes ; sans `avatar`, les initiales. */
export type MockPerson = {
  id: string
  displayName: string
  avatar?: { kind: string; color?: string; preset?: string; version?: number }
}

export type MockDoc = { type: 'doc'; content: unknown[] }

export const paragraph = (text: string): MockDoc => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

export type MockIssue = {
  id: string
  key: string
  number: number
  projectId: string
  type: { id: string; name: string; icon: string; color: string; isEpic: boolean }
  status: { id: string; name: string; category: 'todo' | 'in_progress' | 'done' }
  priority: string
  title: string
  description: MockDoc | null
  reporter: MockPerson | null
  assignee: MockPerson | null
  parent: {
    id: string
    key: string
    number: number
    title: string
    epicColor?: string | null
  } | null
  dueDate: string | null
  startDate: string | null
  rank: string
  points: number | null
  /** Couleur de la pastille d'un epic ; nulle pour les autres types */
  epicColor: string | null
  sprint: { id: string; name: string; state: 'planned' | 'active' | 'closed' } | null
  fixVersion: { id: string; name: string; state: 'unreleased' | 'released' | 'archived' } | null
  labels: string[]
  custom: Record<string, unknown>
  version: number
  createdAt: string
  updatedAt: string
  childCount: number
  commentCount: number
  attachmentCount: number
  linkCount: number
  watcherCount: number
  watching: boolean
  archivedAt: string | null
  archivedBy: MockPerson | null
}

export const WORKFLOW = {
  types: [
    {
      id: TYPE_IDS.epic,
      name: 'Epic',
      icon: 'epic',
      color: 'violet',
      isEpic: true,
      position: 1,
      issueCount: 1,
    },
    {
      id: TYPE_IDS.story,
      name: 'Story',
      icon: 'story',
      color: 'green',
      isEpic: false,
      position: 2,
      issueCount: 1,
    },
    {
      id: TYPE_IDS.task,
      name: 'Tâche',
      icon: 'task',
      color: 'blue',
      isEpic: false,
      position: 3,
      issueCount: 1,
    },
    {
      id: TYPE_IDS.bug,
      name: 'Bug',
      icon: 'bug',
      color: 'red',
      isEpic: false,
      position: 4,
      issueCount: 1,
    },
  ],
  statuses: [
    { id: STATUS_IDS.todo, name: 'À faire', category: 'todo', position: 1, issueCount: 3 },
    { id: STATUS_IDS.doing, name: 'En cours', category: 'in_progress', position: 2, issueCount: 1 },
    { id: STATUS_IDS.done, name: 'Terminé', category: 'done', position: 3, issueCount: 0 },
  ],
  transitions: [],
}

const option = (id: string, label: string, position: number) => ({
  id,
  label,
  position,
  archived: false,
})

export type MockField = {
  id: string
  key: string
  name: string
  kind: string
  required: boolean
  position: number
  typeIds: string[]
  archived: boolean
  options: { id: string; label: string; position: number; archived: boolean }[]
}

export const FIELDS: MockField[] = [
  {
    id: FIELD_IDS.client,
    key: 'client',
    name: 'Client',
    kind: 'text',
    required: true,
    position: 1,
    typeIds: [TYPE_IDS.bug],
    archived: false,
    options: [],
  },
  {
    id: FIELD_IDS.env,
    key: 'environnement',
    name: 'Environnement',
    kind: 'select',
    required: false,
    position: 2,
    typeIds: [],
    archived: false,
    options: [option(OPTION_IDS.prod, 'Production', 1), option(OPTION_IDS.staging, 'Recette', 2)],
  },
  {
    id: FIELD_IDS.estimate,
    key: 'estimation',
    name: 'Estimation',
    kind: 'number',
    required: false,
    position: 3,
    typeIds: [],
    archived: false,
    options: [],
  },
]

const typeRef = (id: string) => {
  const type = WORKFLOW.types.find((candidate) => candidate.id === id)!

  return { id: type.id, name: type.name, icon: type.icon, color: type.color, isEpic: type.isEpic }
}

const statusRef = (id: string) => {
  const status = WORKFLOW.statuses.find((candidate) => candidate.id === id)!

  return {
    id: status.id,
    name: status.name,
    category: status.category as MockIssue['status']['category'],
  }
}

export const issue = (
  projectId: string,
  key: string,
  number: number,
  title: string,
  over: Partial<MockIssue> = {},
): MockIssue => ({
  id: `80000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
  key,
  number,
  projectId,
  type: typeRef(TYPE_IDS.task),
  status: statusRef(STATUS_IDS.todo),
  priority: 'medium',
  title,
  description: null,
  reporter: PEOPLE.ada,
  assignee: null,
  parent: null,
  dueDate: null,
  startDate: null,
  rank: `0|${String(number).padStart(6, '0')}`,
  points: null,
  epicColor: null,
  sprint: null,
  fixVersion: null,
  labels: [],
  custom: {},
  version: 1,
  createdAt: '2026-11-10T09:00:00.000Z',
  updatedAt: '2026-11-16T09:00:00.000Z',
  childCount: 0,
  commentCount: 0,
  attachmentCount: 0,
  linkCount: 0,
  watcherCount: 0,
  watching: false,
  archivedAt: null,
  archivedBy: null,
  ...over,
})

export { statusRef, typeRef }

/** Tickets de départ du projet : un epic, une story, une tâche et un bug. */
export const seedIssues = (projectId: string, key: string): MockIssue[] => [
  issue(projectId, `${key}-1`, 1, "Refonte de l'accueil", {
    type: typeRef(TYPE_IDS.epic),
    priority: 'high',
    childCount: 1,
    updatedAt: '2026-11-12T09:00:00.000Z',
  }),
  issue(projectId, `${key}-2`, 2, 'Page de connexion', {
    type: typeRef(TYPE_IDS.story),
    status: statusRef(STATUS_IDS.doing),
    assignee: PEOPLE.sam,
    parent: {
      id: '80000000-0000-4000-8000-000000000001',
      key: `${key}-1`,
      number: 1,
      title: "Refonte de l'accueil",
      epicColor: null,
    },
    description: paragraph('Reprendre le formulaire de connexion.'),
    labels: ['ux'],
    dueDate: '2026-12-01',
    updatedAt: '2026-11-15T09:00:00.000Z',
  }),
  issue(projectId, `${key}-3`, 3, 'Mettre à jour la documentation', {
    priority: 'low',
    assignee: PEOPLE.ada,
    updatedAt: '2026-11-14T09:00:00.000Z',
  }),
  issue(projectId, `${key}-4`, 4, "Erreur 500 à l'export", {
    type: typeRef(TYPE_IDS.bug),
    priority: 'highest',
    custom: { client: 'Société Exemple' },
    updatedAt: '2026-11-16T08:00:00.000Z',
  }),
]

/** Tickets d'un autre projet lisible (Application mobile) : deux à Ada dont un terminé, un déclaré par Ada, un observé. */
export const seedOtherIssues = (): MockIssue[] => {
  const projectId = '10000000-0000-4000-8000-000000000002'
  const other = (number: number, title: string, over: Partial<MockIssue>): MockIssue =>
    issue(projectId, `BET-${number}`, number, title, {
      id: `81000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
      ...over,
    })

  return [
    other(1, "Écran d'accueil mobile", {
      assignee: PEOPLE.ada,
      priority: 'high',
      status: statusRef(STATUS_IDS.doing),
      createdAt: '2026-11-11T09:00:00.000Z',
    }),
    other(2, 'Notifications push', {
      assignee: PEOPLE.ada,
      status: statusRef(STATUS_IDS.done),
      createdAt: '2026-11-09T09:00:00.000Z',
    }),
    other(3, "Icône de l'application", {
      reporter: PEOPLE.ada,
      assignee: PEOPLE.sam,
      createdAt: '2026-11-12T09:00:00.000Z',
    }),
    other(4, 'Mode hors ligne', {
      reporter: PEOPLE.sam,
      watching: true,
      createdAt: '2026-11-13T09:00:00.000Z',
    }),
  ]
}
