/** Données fictives du lien avec GitLab : connexions, dépôts liés, règles, événements et panneaux de développement. */

export const GITLAB_IDS = {
  team: 'c1000000-0000-4000-8000-000000000001',
  partner: 'c1000000-0000-4000-8000-000000000002',
  linkApp: 'c2000000-0000-4000-8000-000000000001',
  linkDocs: 'c2000000-0000-4000-8000-000000000002',
  ruleMerged: 'c3000000-0000-4000-8000-000000000001',
  ruleOpened: 'c3000000-0000-4000-8000-000000000002',
  eventA: 'c4000000-0000-4000-8000-000000000001',
  eventB: 'c4000000-0000-4000-8000-000000000002',
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Date relative à maintenant, en jours, au format ISO. */
export const inDays = (days: number): string => new Date(Date.now() + days * DAY_MS).toISOString()

export type MockConnection = {
  id: string
  name: string
  baseUrl: string
  tokenHint: string
  tokenExpiresAt: string | null
  scopes: string[] | null
  bot: { id: number; username: string; name: string }
  linkCount: number
  createdAt: string
}

export type MockGitlabLink = {
  id: string
  projectId: string
  connection: { id: string; name: string; baseUrl: string }
  gitlabProject: { id: number; path: string; name: string; webUrl: string | null }
  defaultBranch: string | null
  enabled: boolean
  webhook: boolean
  syncReleasesIn: boolean
  syncReleasesOut: boolean
  reconciledAt: string | null
  createdAt: string
}

export type MockAutomation = {
  id: string
  link: { id: string; repository: string }
  trigger: 'merge_request_opened' | 'merge_request_merged' | 'merge_request_closed'
  targetBranchPattern: string | null
  targetStatus: { id: string; name: string; category: 'todo' | 'in_progress' | 'done' }
  fromDone: boolean
  enabled: boolean
  createdAt: string
}

export type MockDeadEvent = {
  id: string
  linkId: string
  repository: string
  kind: string
  receivedAt: string
  attempts: number
  error: string | null
}

export type MockPipeline = { status: string; webUrl: string | null; at: string }

export type MockDevelopment = {
  branches: {
    linkId: string
    repository: string
    name: string
    webUrl: string | null
    deleted: boolean
    lastPushCommits: number | null
    pipeline: MockPipeline | null
  }[]
  commits: {
    linkId: string
    repository: string
    sha: string
    title: string
    authorName: string
    committedAt: string
    webUrl: string | null
    branch: string | null
  }[]
  commitCount: number
  mergeRequests: {
    linkId: string
    repository: string
    iid: number
    title: string
    state: string
    sourceBranch: string
    targetBranch: string
    webUrl: string | null
    updatedAt: string
    pipeline: MockPipeline | null
  }[]
  releases: {
    linkId: string
    repository: string
    tag: string
    name: string
    webUrl: string | null
    releasedAt: string | null
  }[]
}

export const connection = (
  id: string,
  name: string,
  over: Partial<MockConnection> = {},
): MockConnection => ({
  id,
  name,
  baseUrl: 'https://gitlab.example.com',
  tokenHint: 'x4Kq',
  tokenExpiresAt: inDays(200),
  scopes: ['api'],
  bot: { id: 41, username: 'jalon-bot', name: 'Robot Jalon' },
  linkCount: 0,
  createdAt: '2026-10-01T09:00:00.000Z',
  ...over,
})

export const link = (
  id: string,
  projectId: string,
  path: string,
  over: Partial<MockGitlabLink> = {},
): MockGitlabLink => ({
  id,
  projectId,
  connection: {
    id: GITLAB_IDS.team,
    name: "GitLab de l'équipe",
    baseUrl: 'https://gitlab.example.com',
  },
  gitlabProject: {
    id: 77,
    path,
    name: path.split('/').at(-1) ?? path,
    webUrl: `https://gitlab.example.com/${path}`,
  },
  defaultBranch: 'main',
  enabled: true,
  webhook: true,
  syncReleasesIn: false,
  syncReleasesOut: false,
  reconciledAt: null,
  createdAt: '2026-10-02T09:00:00.000Z',
  ...over,
})

export const emptyDevelopment = (): MockDevelopment => ({
  branches: [],
  commits: [],
  commitCount: 0,
  mergeRequests: [],
  releases: [],
})

/** Panneau garni : une demande de fusion fusionnée, une ouverte, deux branches dont une supprimée, des commits, une release. */
export const populatedDevelopment = (): MockDevelopment => ({
  mergeRequests: [
    {
      linkId: GITLAB_IDS.linkApp,
      repository: 'equipe/portail',
      iid: 12,
      title: 'ALP-2 Page de connexion unifiée',
      state: 'merged',
      sourceBranch: 'alp-2-page-de-connexion',
      targetBranch: 'main',
      webUrl: 'https://gitlab.example.com/equipe/portail/-/merge_requests/12',
      updatedAt: inDays(-2),
      pipeline: {
        status: 'success',
        webUrl: 'https://gitlab.example.com/equipe/portail/-/pipelines/9',
        at: inDays(-2),
      },
    },
    {
      linkId: GITLAB_IDS.linkApp,
      repository: 'equipe/portail',
      iid: 15,
      title: 'ALP-2 Correctifs de relecture',
      state: 'opened',
      sourceBranch: 'alp-2-relecture',
      targetBranch: 'release/1.1',
      webUrl: null,
      updatedAt: inDays(-1),
      pipeline: { status: 'failed', webUrl: null, at: inDays(-1) },
    },
  ],
  branches: [
    {
      linkId: GITLAB_IDS.linkApp,
      repository: 'equipe/portail',
      name: 'alp-2-page-de-connexion',
      webUrl: 'https://gitlab.example.com/equipe/portail/-/tree/alp-2-page-de-connexion',
      deleted: true,
      lastPushCommits: 3,
      pipeline: null,
    },
    {
      linkId: GITLAB_IDS.linkApp,
      repository: 'equipe/portail',
      name: 'alp-2-relecture',
      webUrl: 'https://gitlab.example.com/equipe/portail/-/tree/alp-2-relecture',
      deleted: false,
      lastPushCommits: 1,
      pipeline: {
        status: 'running',
        webUrl: 'https://gitlab.example.com/equipe/portail/-/pipelines/10',
        at: inDays(0),
      },
    },
  ],
  commits: [
    {
      linkId: GITLAB_IDS.linkApp,
      repository: 'equipe/portail',
      sha: '9f3c2ab41d0e7788aa11bb22cc33dd44ee55ff66',
      title: 'ALP-2 Unifie le formulaire de connexion',
      authorName: 'Sam Durand',
      committedAt: inDays(-3),
      webUrl: 'https://gitlab.example.com/equipe/portail/-/commit/9f3c2ab41d0e',
      branch: 'alp-2-page-de-connexion',
    },
  ],
  commitCount: 1,
  releases: [
    {
      linkId: GITLAB_IDS.linkApp,
      repository: 'equipe/portail',
      tag: 'v1.1.0',
      name: 'Version 1.1.0',
      webUrl: 'https://gitlab.example.com/equipe/portail/-/releases/v1.1.0',
      releasedAt: inDays(-1),
    },
  ],
})
