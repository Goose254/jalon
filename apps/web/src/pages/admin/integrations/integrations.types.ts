// -- Imports internes --
import type { GitlabConnection } from '@/types/gitlab/gitlab.types'
import type { WebhookDestination } from '@/types/integrations/webhooks.types'

/** Propriétés du tableau des connexions */
export type ConnectionsTableProps = {
  connections: readonly GitlabConnection[]
  onEdit: (connection: GitlabConnection) => void
  onDelete: (connection: GitlabConnection) => void
}

/** Propriétés de la cellule du jeton : empreinte masquée et expiration */
export type TokenCellProps = {
  connection: GitlabConnection
}

/** Propriétés de la boîte de création ou de modification d'une connexion */
export type ConnectionDialogProps = {
  /** Connexion à modifier ; nulle pour une création */
  connection: GitlabConnection | null
  opened: boolean
  onClose: () => void
}

/** Propriétés de la boîte de suppression d'une connexion */
export type DeleteConnectionDialogProps = {
  connection: GitlabConnection | null
  opened: boolean
  onClose: () => void
}

/** Champ de la boîte qui porte un refus du serveur */
export type ConnectionField = 'baseUrl' | 'token'

/** Champ de la boîte que la validation a refusé ; nul quand tout est valide */
export type ConnectionMissing = 'name' | 'baseUrl' | 'token' | null

/** Propriétés du tableau des destinations */
export type DestinationsTableProps = {
  destinations: readonly WebhookDestination[]
  onRemove: (destination: WebhookDestination) => void
}

/** Propriétés de la boîte d'ajout d'une destination */
export type DestinationDialogProps = {
  opened: boolean
  onClose: () => void
}

/** Propriétés de la confirmation de retrait d'une destination */
export type RemoveDestinationDialogProps = {
  /** Destination à retirer ; nulle quand la boîte est fermée */
  destination: WebhookDestination | null
  opened: boolean
  onClose: () => void
}
