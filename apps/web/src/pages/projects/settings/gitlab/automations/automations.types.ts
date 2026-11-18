// -- Imports internes --
import type {
  AutomationLink,
  GitlabAutomation,
  UpdateAutomationInput,
} from '@/types/gitlab/gitlab.types'

/** Propriétés de la phrase qui dit ce qu'une règle fait */
export type AutomationSentenceProps = {
  automation: GitlabAutomation
}

/** Propriétés du tableau des règles */
export type AutomationsTableProps = {
  automations: readonly GitlabAutomation[]
  /** Détermine si la personne peut écrire les règles ; sinon le tableau est en lecture seule */
  canManage: boolean
  /** Détermine si une écriture est en cours */
  busy: boolean
  onToggle: (automation: GitlabAutomation) => void
  onEdit: (automation: GitlabAutomation) => void
  onDelete: (automation: GitlabAutomation) => void
}

/** Propriétés de la boîte de création ou de modification d'une règle */
export type AutomationDialogProps = {
  projectId: string
  /** Règle à modifier ; nulle pour une création */
  automation: GitlabAutomation | null
  /** Dépôts auxquels la règle peut se rattacher */
  links: readonly AutomationLink[]
  opened: boolean
  onClose: () => void
}

/** Propriétés de la boîte de suppression d'une règle */
export type DeleteAutomationDialogProps = {
  projectId: string
  automation: GitlabAutomation | null
  opened: boolean
  onClose: () => void
}

/** Changement d'une règle tel que le serveur le reçoit */
export type AutomationUpdate = UpdateAutomationInput

/** Champ de la boîte que la validation a refusé ; nul quand tout est valide */
export type AutomationMissing = 'link' | 'status' | 'pattern' | null
