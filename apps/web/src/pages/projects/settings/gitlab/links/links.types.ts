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
  /** Appelé pour enregistrer le webhook d'un lien qui n'en a pas */
  onRegister: (link: GitlabLink) => void
  /** Identifiant du lien en cours de resynchronisation, le cas échéant */
  reconcilingId: string | null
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

/** Propriétés de l'état de l'enregistrement d'un webhook */
export type RegisterNoticeProps = {
  /** Dépôt dont le webhook est en cours d'enregistrement */
  pending: string | null
  /** Dépôt dont le webhook vient d'être enregistré */
  done: string | null
  error: Error | null
}

/** Propriétés du choix du mode de réception des événements */
export type LinkModeChoiceProps = {
  /** Vrai quand les événements arrivent par webhook */
  webhook: boolean
  onChange: (webhook: boolean) => void
}

/** Propriétés du message d'un refus de lien */
export type LinkRefusalProps = {
  error: Error
  /** Vrai tant qu'un envoi est en cours */
  busy: boolean
  /** Appelé pour relier le dépôt sans webhook ; absent quand le lien l'est déjà */
  onWithoutWebhook?: () => void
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
