// -- Imports internes --
import type { GitlabLink, LinkChange, ReconcileResult } from '@/types/gitlab/gitlab.types'

/** Propriétés du tableau des dépôts liés */
export type LinksTableProps = {
  projectId: string
  links: readonly GitlabLink[]
  /** Appelé pour activer ou désactiver un lien */
  onToggle: (link: GitlabLink) => void
  /** Appelé pour relire les changements d'un lien sur GitLab */
  onReconcile: (link: GitlabLink) => void
  onUnlink: (link: GitlabLink) => void
  /** Détermine si une écriture sur les liens est en cours */
  busy: boolean
  /** Appelé pour régler la synchronisation des releases d'un lien */
  onSync: (link: GitlabLink, change: LinkChange) => void
}

/** Propriétés de l'indicateur de santé d'un lien */
export type LinkHealthProps = {
  projectId: string
  linkId: string
  /** Ce que l'indicateur montre : la pastille d'état, ou la phrase qui explique quoi faire */
  part: 'badge' | 'text'
}

/** Propriétés des interrupteurs de synchronisation des releases */
export type SyncCellProps = {
  link: GitlabLink
  busy: boolean
  onSync: LinksTableProps['onSync']
}

/** Propriétés de la boîte « Lier un dépôt » */
export type LinkDialogProps = {
  projectId: string
  opened: boolean
  onClose: () => void
}

/** Propriétés de la boîte de retrait d'un lien */
export type UnlinkDialogProps = {
  projectId: string
  link: GitlabLink | null
  opened: boolean
  onClose: () => void
}

/** Ce que la dernière resynchronisation a relu, avec le dépôt concerné */
export type ReconcileReport = {
  repository: string
  result: ReconcileResult
}

/** Propriétés de l'état de la dernière resynchronisation */
export type ReconcileNoticeProps = {
  report: ReconcileReport | null
  pending: string | null
  error: Error | null
}
