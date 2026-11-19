import type {
  Development,
  GitlabAutomation,
  GitlabConnection,
  GitlabLink,
} from '@/types/gitlab/gitlab.types'

export const CONNECTION: GitlabConnection = {
  id: 'k1',
  name: "GitLab de l'équipe",
  baseUrl: 'https://gitlab.example.com',
  tokenHint: 'x4Kq',
  tokenExpiresAt: '2030-01-01T00:00:00.000Z',
  scopes: ['api'],
  bot: { id: 41, username: 'jalon-bot', name: 'Robot Jalon' },
  linkCount: 1,
  createdAt: '2026-10-01T09:00:00.000Z',
}

export const LINK: GitlabLink = {
  id: 'l1',
  projectId: 'p1',
  connection: { id: 'k1', name: "GitLab de l'équipe", baseUrl: 'https://gitlab.example.com' },
  gitlabProject: {
    id: 77,
    path: 'equipe/portail',
    name: 'portail',
    webUrl: 'https://gitlab.example.com/equipe/portail',
  },
  defaultBranch: 'main',
  enabled: true,
  webhook: true,
  syncReleasesIn: false,
  syncReleasesOut: true,
  reconciledAt: null,
  createdAt: '2026-10-02T09:00:00.000Z',
}

export const AUTOMATION: GitlabAutomation = {
  id: 'a1',
  link: { id: 'l1', repository: 'equipe/portail' },
  trigger: 'merge_request_merged',
  targetBranchPattern: 'main',
  targetStatus: { id: 's2', name: 'Terminé', category: 'done' },
  fromDone: false,
  enabled: true,
  createdAt: '2026-10-03T09:00:00.000Z',
}

export const DEVELOPMENT: Development = {
  links: [{ id: 'l1', repository: 'equipe/portail', enabled: true, defaultBranch: 'main' }],
  branches: [
    {
      linkId: 'l1',
      repository: 'equipe/portail',
      name: 'alp-2-page',
      webUrl: 'https://gitlab.example.com/equipe/portail/-/tree/alp-2-page',
      deleted: false,
      lastPushCommits: 2,
      pipeline: null,
    },
  ],
  commits: [],
  commitCount: 0,
  mergeRequests: [],
  releases: [],
}
