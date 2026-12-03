// -- Imports bibliothèques --
import type { WebhookEvent } from '@jalon/shared'

// -- Imports internes --
import type { Webhook, WebhookDelivery } from '@/types/integrations/webhooks.types'
import type { Project } from '@/types/projects/projects.types'

/** Propriétés d'une section qui lit le projet des paramètres */
export type WebhooksSectionProps = {
  project: Project
}

/** Groupe d'événements du formulaire : tickets, sprints, versions ou pages */
export type EventGroupId = 'issues' | 'sprints' | 'versions' | 'pages'

/** Un groupe d'événements et ses membres, dans l'ordre du catalogue */
export type EventGroup = {
  id: EventGroupId
  events: readonly WebhookEvent[]
}

/** Propriétés du tableau des webhooks */
export type WebhooksTableProps = {
  webhooks: readonly Webhook[]
  onEdit: (webhook: Webhook) => void
  onToggle: (webhook: Webhook) => void
  onTest: (webhook: Webhook) => void
  onRotate: (webhook: Webhook) => void
  onDeliveries: (webhook: Webhook) => void
  onDelete: (webhook: Webhook) => void
}

/** Propriétés de la cellule d'état d'un webhook */
export type WebhookStateCellProps = {
  webhook: Webhook
}

/** Propriétés des pastilles d'événements d'un webhook */
export type EventBadgesProps = {
  events: readonly WebhookEvent[]
}

/** Propriétés de la liste à cocher des événements */
export type EventsChecklistProps = {
  selected: ReadonlySet<WebhookEvent>
  error?: string
  onChange: (selected: ReadonlySet<WebhookEvent>) => void
}

/** Propriétés de la boîte de création ou de modification d'un webhook */
export type WebhookDialogProps = {
  project: Project
  /** Webhook à modifier ; nul pour une création */
  webhook: Webhook | null
  opened: boolean
  onClose: () => void
}

/** Saisie du formulaire d'un webhook */
export type WebhookDraft = {
  name: string
  url: string
  events: ReadonlySet<WebhookEvent>
  enabled: boolean
}

/** Champ du formulaire que la validation a refusé ; nul quand tout est valide */
export type WebhookMissing = 'name' | 'url' | 'events' | null

/** Propriétés du formulaire d'un webhook */
export type WebhookFormProps = {
  draft: WebhookDraft
  missing: WebhookMissing
  /** Erreur du serveur à afficher près des champs */
  error: Error | null
  /** Détermine si la personne peut ouvrir l'administration des destinations */
  canOpenDestinations: boolean
  /** Détermine si le formulaire modifie un webhook : le champ « activé » n'y figure que pour une création */
  editing: boolean
  onChange: (draft: WebhookDraft) => void
  onSubmit: () => void
}

/** Propriétés de la boîte qui montre le secret une seule fois */
export type WebhookSecretDialogProps = {
  /** Secret à montrer ; nul quand la boîte est fermée */
  secret: string | null
  onClose: () => void
}

/** Propriétés de la boîte de rotation du secret */
export type RotateSecretDialogProps = {
  projectId: string
  webhook: Webhook | null
  opened: boolean
  onClose: () => void
}

/** Propriétés de la confirmation de suppression d'un webhook */
export type DeleteWebhookDialogProps = {
  projectId: string
  webhook: Webhook | null
  opened: boolean
  onClose: () => void
}

/** Propriétés du panneau des livraisons */
export type DeliveriesPanelProps = {
  projectId: string
  /** Webhook dont le panneau montre les livraisons ; nul quand il est fermé */
  webhook: Webhook | null
  onClose: () => void
}

/** Propriétés du tableau des livraisons */
export type DeliveriesTableProps = {
  deliveries: readonly WebhookDelivery[]
  /** Identifiant de la livraison en cours de rejeu */
  replaying: string | null
  onReplay: (delivery: WebhookDelivery) => void
}
