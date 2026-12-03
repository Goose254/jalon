// -- Imports bibliothèques --
import type { GitlabAutomationTrigger, IssueStatusCategory } from '@jalon/shared'

/** Connexion GitLab de l'instance : le jeton n'y figure que par ses quatre derniers caractères */
export type GitlabConnection = {
  id: string
  name: string
  baseUrl: string
  /** Quatre derniers caractères du jeton */
  tokenHint: string
  /** Date d'expiration du jeton ; nulle quand GitLab ne la donne pas ou qu'il n'expire pas */
  tokenExpiresAt: string | null
  scopes: string[] | null
  bot: { id: number; username: string; name: string }
  linkCount: number
  createdAt: string
}

/** Saisie de la création d'une connexion */
export type NewConnectionInput = {
  name: string
  baseUrl: string
  token: string
}

/** Changement d'une connexion : les champs absents restent inchangés, le jeton compris */
export type ConnectionChange = Partial<NewConnectionInput>

/** Modification d'une connexion */
export type UpdateConnectionInput = {
  id: string
  change: ConnectionChange
}

/** Connexion proposée à un projet : ni jeton ni robot */
export type GitlabConnectionChoice = {
  id: string
  name: string
  baseUrl: string
}

/** Dépôt GitLab lié à un projet */
export type GitlabLink = {
  id: string
  projectId: string
  connection: GitlabConnectionChoice
  gitlabProject: { id: number; path: string; name: string; webUrl: string | null }
  defaultBranch: string | null
  enabled: boolean
  /** Faux pour un lien sans webhook : rien n'est reçu, tout se relit par la resynchronisation */
  webhook: boolean
  syncReleasesIn: boolean
  syncReleasesOut: boolean
  reconciledAt: string | null
  createdAt: string
}

/** Saisie du lien d'un dépôt : le projet GitLab par son chemin ou son identifiant numérique */
export type NewLinkInput = {
  connectionId: string
  project: string
  /** Faux : le dépôt est lié sans webhook, avec une synchronisation manuelle */
  webhook: boolean
  syncReleasesIn: boolean
  syncReleasesOut: boolean
}

/** Changement d'un lien */
export type LinkChange = {
  enabled?: boolean
  syncReleasesIn?: boolean
  syncReleasesOut?: boolean
}

/** Modification d'un lien */
export type UpdateLinkInput = {
  id: string
  change: LinkChange
}

/** État de santé d'un lien, tel que GitLab le montre */
export type GitlabHealthState =
  | 'ok'
  | 'hook_missing'
  | 'hook_disabled'
  | 'hook_url_changed'
  | 'no_webhook'
  | 'project_missing'
  | 'token_rejected'
  | 'unreachable'

/** Ce que la réconciliation d'un lien a relu */
export type ReconcileResult = {
  mergeRequests: number
  tags: number
  /** Branches dont le nom cite un ticket du projet */
  branches: number
  /** Commits relus sur les merge requests ouvertes */
  commits: number
  since: string | null
}

/** Résultat du retrait d'un lien : faux quand le webhook est resté sur GitLab */
export type UnlinkResult = {
  hookRemoved: boolean
}

/** Événement abandonné après trop d'échecs */
export type DeadEvent = {
  id: string
  linkId: string
  repository: string
  kind: string
  receivedAt: string
  attempts: number
  /** Code court de la dernière erreur */
  error: string | null
}

/** Règle d'automatisation : un événement de demande de fusion déplace le ticket vers un statut */
export type GitlabAutomation = {
  id: string
  link: { id: string; repository: string }
  trigger: GitlabAutomationTrigger
  targetBranchPattern: string | null
  targetStatus: { id: string; name: string; category: IssueStatusCategory }
  fromDone: boolean
  enabled: boolean
  createdAt: string
}

/** Dépôt auquel une règle peut se rattacher */
export type AutomationLink = {
  id: string
  repository: string
  enabled: boolean
  /** Faux pour un dépôt lié sans webhook */
  webhook: boolean
}

/** Règles d'un projet et dépôts qu'elles peuvent viser */
export type AutomationList = {
  automations: GitlabAutomation[]
  links: AutomationLink[]
}

/** Saisie d'une règle */
export type NewAutomationInput = {
  linkId: string
  trigger: GitlabAutomationTrigger
  targetBranchPattern: string | null
  targetStatusId: string
  fromDone: boolean
  enabled: boolean
}

/** Changement d'une règle */
export type AutomationChange = Partial<Omit<NewAutomationInput, 'linkId'>>

/** Modification d'une règle */
export type UpdateAutomationInput = {
  id: string
  change: AutomationChange
}

/** Dernier pipeline d'une branche ou d'une demande de fusion */
export type DevelopmentPipeline = {
  status: string
  webUrl: string | null
  at: string
}

/** Branche liée au ticket */
export type DevelopmentBranch = {
  linkId: string
  repository: string
  name: string
  webUrl: string | null
  deleted: boolean
  lastPushCommits: number | null
  pipeline: DevelopmentPipeline | null
}

/** Commit lié au ticket */
export type DevelopmentCommit = {
  linkId: string
  repository: string
  sha: string
  title: string
  authorName: string
  committedAt: string
  webUrl: string | null
  branch: string | null
}

/** Demande de fusion liée au ticket */
export type DevelopmentMergeRequest = {
  linkId: string
  repository: string
  iid: number
  title: string
  state: string
  sourceBranch: string
  targetBranch: string
  webUrl: string | null
  updatedAt: string
  pipeline: DevelopmentPipeline | null
}

/** Release GitLab liée au ticket */
export type DevelopmentRelease = {
  linkId: string
  repository: string
  tag: string
  name: string
  webUrl: string | null
  releasedAt: string | null
}

/** Dépôt sur lequel une branche ou une demande de fusion peut être créée */
export type DevelopmentLink = {
  id: string
  repository: string
  enabled: boolean
  /** Branche par défaut du dépôt, connue après la première lecture du projet GitLab */
  defaultBranch: string | null
}

/** Panneau de développement d'un ticket */
export type Development = {
  links: DevelopmentLink[]
  branches: DevelopmentBranch[]
  commits: DevelopmentCommit[]
  /** Nombre total de commits liés, au-delà des cinquante servis */
  commitCount: number
  mergeRequests: DevelopmentMergeRequest[]
  releases: DevelopmentRelease[]
}

/** Saisie de la création d'une branche depuis un ticket */
export type NewBranchInput = {
  linkId?: string
  name?: string
  ref?: string
}

/** Branche créée */
export type CreatedBranch = {
  linkId: string
  repository: string
  name: string
  webUrl: string | null
}

/** Saisie de la création d'une demande de fusion depuis un ticket */
export type NewMergeRequestInput = {
  linkId?: string
  sourceBranch: string
  targetBranch?: string
  title?: string
}

/** Demande de fusion créée */
export type CreatedMergeRequest = {
  linkId: string
  repository: string
  iid: number
  title: string
  state: string
  sourceBranch: string
  targetBranch: string
  webUrl: string | null
}

/** Origine d'un déplacement automatique, lue dans l'historique d'un ticket */
export type AutomationSource = {
  iid: number
  title: string
  url: string | null
  repository: string
  /** Vrai quand la règle a déplacé le ticket dans une colonne dont la limite bloquante était atteinte */
  wipLimitExceeded: boolean
}
