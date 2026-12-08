// -- Imports bibliothèques --
import type {
  EpicColor,
  IssueStatusCategory,
  SprintState,
  VersionReleaseTreatment,
  VersionState,
} from '@jalon/shared'

// -- Imports internes --
import type { Issue, IssueStatusRef, IssueTypeRef, UserRef } from '@/types/issues/issues.types'

/** Tickets d'une version ou d'un sprint et leurs points, au total et parmi ceux qui sont terminés */
export type PlanningTotals = {
  issues: number
  points: number
  doneIssues: number
  donePoints: number
}

/** Version telle que l'API la sert */
export type Version = {
  id: string
  name: string
  description: string
  /** Dates au format `AAAA-MM-JJ` */
  startDate: string | null
  releaseDate: string | null
  state: VersionState
  /** Instant de la livraison ; nul tant que la version n'est pas livrée */
  releasedAt: string | null
  totals: PlanningTotals
}

/** Corps de création d'une version */
export type CreateVersionInput = {
  name: string
  description?: string
  startDate?: string | null
  releaseDate?: string | null
}

/** Champs modifiables d'une version */
export type UpdateVersionInput = {
  name?: string
  description?: string
  startDate?: string | null
  releaseDate?: string | null
}

/** Corps de la livraison d'une version */
export type ReleaseVersionInput = {
  releaseDate?: string
  unfinished?: VersionReleaseTreatment
  moveToVersionId?: string
}

/** Variables d'une modification de version */
export type UpdateVersionVariables = {
  id: string
  change: UpdateVersionInput
}

/** Variables de la livraison d'une version */
export type ReleaseVersionVariables = {
  id: string
  input: ReleaseVersionInput
}

/** Page des tickets d'une version */
export type VersionIssuePage = {
  issues: Issue[]
  total: number
  nextCursor: string | null
}

/** Ticket du résumé de livraison */
export type SummaryIssue = {
  id: string
  key: string
  number: number
  title: string
  points: number | null
  status: IssueStatusRef
}

/** Tickets d'une version d'un même type */
export type SummaryGroup = {
  type: IssueTypeRef
  total: number
  points: number
  issues: SummaryIssue[]
  /** Nombre de tickets au-delà de ceux listés */
  beyond: number
}

/** Résumé de livraison : les tickets d'une version par type */
export type VersionSummary = {
  version: Version
  /** Vrai quand livrer la version crée une release GitLab : un lien actif du projet la demande */
  gitlabReleaseSync: boolean
  groups: SummaryGroup[]
}

/** Enfants d'un epic par catégorie de statut, et leurs points */
export type EpicProgress = {
  total: number
  todo: number
  inProgress: number
  done: number
  points: { total: number; done: number }
}

/** Epic avec son avancement */
export type Epic = {
  id: string
  key: string
  number: number
  title: string
  /** Couleur de la pastille ; nulle pour la pastille neutre */
  epicColor: EpicColor | null
  /** Compteur d'écritures ; une modification depuis la liste le reprend */
  version: number
  status: { id: string; name: string; category: IssueStatusCategory }
  assignee: UserRef | null
  startDate: string | null
  dueDate: string | null
  progress: EpicProgress
}

/** Epics du projet */
export type EpicPage = {
  epics: Epic[]
  /** Epics du projet, ceux au-delà de la limite compris */
  total: number
  beyond: number
}

/** Feuille de route : les epics et les versions non archivées */
export type Roadmap = EpicPage & {
  versions: Version[]
}

/** Sprint proposé à un ticket */
export type SprintChoice = {
  id: string
  name: string
  state: SprintState
}
