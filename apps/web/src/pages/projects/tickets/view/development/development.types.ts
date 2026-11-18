// -- Imports internes --
import type { TicketContext } from '@/pages/projects/tickets/view/view.types'
import type {
  Development,
  DevelopmentBranch,
  DevelopmentCommit,
  DevelopmentLink,
  DevelopmentMergeRequest,
  DevelopmentPipeline,
  DevelopmentRelease,
} from '@/types/gitlab/gitlab.types'

/** Propriétés du panneau de développement d'un ticket */
export type DevelopmentSectionProps = {
  context: TicketContext
  development: Development
}

/** Propriétés d'une liste du panneau */
export type DevelopmentBranchesProps = {
  branches: readonly DevelopmentBranch[]
}

export type DevelopmentMergeRequestsProps = {
  mergeRequests: readonly DevelopmentMergeRequest[]
}

export type DevelopmentCommitsProps = {
  commits: readonly DevelopmentCommit[]
  /** Nombre total de commits liés, au-delà de ceux que le serveur sert */
  total: number
}

export type DevelopmentReleasesProps = {
  releases: readonly DevelopmentRelease[]
}

/** Propriétés de la pastille du dernier pipeline */
export type PipelineBadgeProps = {
  pipeline: DevelopmentPipeline
}

/** Propriétés des actions du panneau */
export type DevelopmentActionsProps = {
  context: TicketContext
  development: Development
}

/** Propriétés des boîtes de création depuis un ticket */
export type DevelopmentDialogProps = {
  context: TicketContext
  /** Dépôts actifs sur lesquels créer */
  links: readonly DevelopmentLink[]
  /** Branches du ticket, parmi lesquelles une demande de fusion choisit sa source */
  branches: readonly DevelopmentBranch[]
  onClose: () => void
}

/** Boîte de création ouverte depuis les actions du panneau ; nulle quand aucune ne l'est */
export type DevelopmentDialogKind = 'branch' | 'mergeRequest' | null
