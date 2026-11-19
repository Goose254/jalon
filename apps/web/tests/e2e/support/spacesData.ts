import { PROJECT_IDS } from '@tests/e2e/support/projectsData'

export const SPACE_IDS = {
  wiki: '50000000-0000-4000-8000-000000000001',
  archived: '50000000-0000-4000-8000-000000000002',
  knowledge: '50000000-0000-4000-8000-000000000003',
}

export const PAGE_IDS = {
  home: '60000000-0000-4000-8000-000000000001',
  start: '60000000-0000-4000-8000-000000000002',
  install: '60000000-0000-4000-8000-000000000003',
  procedures: '60000000-0000-4000-8000-000000000004',
  glossary: '60000000-0000-4000-8000-000000000005',
  archivedOld: '60000000-0000-4000-8000-000000000006',
  knowledgeHome: '60000000-0000-4000-8000-000000000007',
  archivedSpacePage: '60000000-0000-4000-8000-000000000008',
}

export const WRITER = [
  'page.read',
  'page.create',
  'page.edit',
  'page.delete',
  'page.restrict',
  'page.comment',
  'page.comment.moderate',
  'space.settings.manage',
  'space.members.manage',
]

export const READER = ['page.read']

export type MockSpace = {
  id: string
  key: string
  name: string
  description: string
  projectId: string | null
  archivedAt: string | null
  createdAt: string
  permissions: string[]
}

export type MockPage = {
  id: string
  spaceId: string
  parentId: string | null
  title: string
  rank: string
  content: unknown
  contentFlagged: boolean
  archivedAt: string | null
  viewRestricted: boolean
  editRestricted: boolean
  permissions: string[]
  lastEditor: { id: string; displayName: string } | null
  kind?: 'page' | 'folder'
  icon?: string | null
  iconColor?: string | null
}

export type MockVersion = {
  id: string
  sequence: number
  label: string | null
  origin: 'close' | 'idle' | 'manual' | 'restore'
  author: { id: string; displayName: string } | null
  contributors: { id: string; displayName: string }[]
  createdAt: string
  content: unknown
}

export type MockComment = {
  id: string
  author: { id: string; displayName: string } | null
  body: unknown
  createdAt: string
  editedAt: string | null
  resolved: boolean
  resolvedAt: string | null
  resolvedBy: { id: string; displayName: string } | null
}

export const ADA = { id: '00000000-0000-4000-8000-000000000001', displayName: 'Ada Admin' }
export const SAM = { id: '20000000-0000-4000-8000-000000000001', displayName: 'Sam Durand' }

export const space = (
  id: string,
  key: string,
  name: string,
  over: Partial<MockSpace> = {},
): MockSpace => ({
  id,
  key,
  name,
  description: '',
  projectId: null,
  archivedAt: null,
  createdAt: '2026-10-01T09:00:00.000Z',
  permissions: WRITER,
  ...over,
})

export const doc = (text: string): unknown => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

export const page = (
  id: string,
  spaceId: string,
  title: string,
  rank: string,
  over: Partial<MockPage> = {},
): MockPage => ({
  id,
  spaceId,
  parentId: null,
  title,
  rank,
  content: doc(`Contenu de ${title}`),
  contentFlagged: false,
  archivedAt: null,
  viewRestricted: false,
  editRestricted: false,
  permissions: WRITER,
  lastEditor: ADA,
  ...over,
})

export const SEED_SPACES = (): MockSpace[] => [
  space(SPACE_IDS.wiki, 'WIKI', 'Guide interne', { description: "Pratiques de l'équipe." }),
  space(SPACE_IDS.archived, 'OLD', 'Ancien guide', {
    archivedAt: '2026-09-01T09:00:00.000Z',
    permissions: READER,
  }),
  space(SPACE_IDS.knowledge, 'ALP', 'Refonte du portail', {
    projectId: PROJECT_IDS.alpha,
    description: 'Base de connaissances du projet.',
  }),
]

export const SEED_PAGES = (): MockPage[] => [
  page(PAGE_IDS.home, SPACE_IDS.wiki, 'Accueil', 'a'),
  page(PAGE_IDS.start, SPACE_IDS.wiki, 'Démarrage', 'a', { parentId: PAGE_IDS.home }),
  page(PAGE_IDS.install, SPACE_IDS.wiki, 'Installation', 'a', { parentId: PAGE_IDS.start }),
  page(PAGE_IDS.procedures, SPACE_IDS.wiki, 'Procédures', 'b', {
    parentId: PAGE_IDS.home,
    viewRestricted: true,
  }),
  page(PAGE_IDS.glossary, SPACE_IDS.wiki, 'Glossaire', 'b', { editRestricted: true }),
  page(PAGE_IDS.archivedOld, SPACE_IDS.wiki, 'Ancienne page', 'c', {
    archivedAt: '2026-10-20T09:00:00.000Z',
  }),
  page(PAGE_IDS.knowledgeHome, SPACE_IDS.knowledge, 'Accueil du projet', 'a'),
  page(PAGE_IDS.archivedSpacePage, SPACE_IDS.archived, 'Page figée', 'a', { permissions: READER }),
]
