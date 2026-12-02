// -- Imports internes --
import type {
  AssistantAccess,
  ConsentChoice,
  ConsentRequest,
} from '@/types/assistants/assistants.types'
import type { AuthUser } from '@/types/auth/auth.types'

/** Raisons d'échec que l'écran de consentement sait expliquer */
export type ConsentFailureReason = 'request' | 'expired' | 'limit' | 'disabled' | 'generic'

/** Propriétés de la page d'échec de l'écran de consentement */
export type ConsentFailureProps = {
  /** Ce qui a échoué */
  reason: ConsentFailureReason
}

/** Propriétés de l'écran qui charge une demande */
export type ConsentScreenProps = {
  /** Identifiant de la demande, lu dans l'adresse */
  requestId: string
}

/** Ce que la personne a choisi, avant l'envoi */
export type ConsentChoices = {
  /** Lecture seule, ou lecture et écriture */
  access: AssistantAccess
  /** Vrai pour tous les projets et espaces, faux pour une sélection */
  everything: boolean
  /** Projets cochés */
  projects: readonly string[]
  /** Espaces cochés */
  spaces: readonly string[]
}

/** Propriétés du formulaire de consentement */
export type ConsentFormProps = {
  /** Identifiant de la demande */
  requestId: string
  /** La demande, telle que le serveur la décrit */
  request: ConsentRequest
  /** La personne connectée */
  user: AuthUser
  /** Appelé quand la demande ne peut plus aboutir */
  onFailure: (reason: ConsentFailureReason) => void
}

/** Propriétés de la sélection des projets et des espaces */
export type ConsentScopeFieldsProps = {
  /** Projets que la personne lit */
  projects: readonly ConsentChoice[]
  /** Espaces autonomes que la personne lit */
  spaces: readonly ConsentChoice[]
  /** Choix en cours */
  choices: ConsentChoices
  /** Remplace le choix en cours */
  onChange: (choices: ConsentChoices) => void
  /** Vrai pendant l'envoi */
  disabled: boolean
}
