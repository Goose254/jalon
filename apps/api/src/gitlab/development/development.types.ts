/** Une branche liée au ticket. */
export type DevelopmentBranch = {
  linkId: string
  /** Chemin du projet GitLab, pour l'affichage. */
  repository: string
  name: string
  webUrl: string | null
  deleted: boolean
  /** Total de commits du dernier envoi. */
  lastPushCommits: number | null
  pipeline: DevelopmentPipeline | null
}

export type DevelopmentCommit = {
  linkId: string
  repository: string
  sha: string
  title: string
  authorName: string
  committedAt: Date
  webUrl: string | null
  branch: string | null
}

export type DevelopmentMergeRequest = {
  linkId: string
  repository: string
  iid: number
  title: string
  state: string
  sourceBranch: string
  targetBranch: string
  webUrl: string | null
  updatedAt: Date
  pipeline: DevelopmentPipeline | null
}

export type DevelopmentPipeline = {
  status: string
  webUrl: string | null
  at: Date
}

export type DevelopmentRelease = {
  linkId: string
  repository: string
  tag: string
  name: string
  webUrl: string | null
  releasedAt: Date | null
}

/** Le panneau de développement d'un ticket. */
export type DevelopmentView = {
  /** Liens actifs du projet : ce qu'une action de création peut viser. */
  links: { id: string; repository: string; enabled: boolean; defaultBranch: string | null }[]
  branches: DevelopmentBranch[]
  commits: DevelopmentCommit[]
  /** Nombre de commits liés au ticket, au-delà des 50 plus récents servis. */
  commitCount: number
  mergeRequests: DevelopmentMergeRequest[]
  releases: DevelopmentRelease[]
}
