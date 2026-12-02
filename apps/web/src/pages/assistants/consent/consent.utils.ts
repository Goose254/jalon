// -- Imports internes --
import type { ConsentChoices, ConsentFailureReason } from '@/pages/assistants/consent/types'
import { ApiClientError } from '@/services/api/client'
import type { ConsentDecision } from '@/types/assistants/assistants.types'

/**
 * Raisons d'une page d'erreur que le serveur peut poser dans l'adresse ; toute autre valeur est générique. Le serveur
 * ne dit pas laquelle des fautes d'une demande il a vue : une seule raison les couvre toutes.
 */
const PAGE_REASONS: ReadonlyMap<string, ConsentFailureReason> = new Map<
  string,
  ConsentFailureReason
>([['demande', 'request']])

/** La raison d'échec désignée par le paramètre `erreur` de l'adresse. */
export const pageReason = (value: string): ConsentFailureReason =>
  PAGE_REASONS.get(value) ?? 'generic'

/**
 * La raison d'un refus de l'API : une demande introuvable a expiré, sauf quand les connexions personnelles sont
 * coupées ; une limite atteinte est dite comme telle.
 */
export const failureOf = (error: unknown): ConsentFailureReason => {
  if (!(error instanceof ApiClientError)) {
    return 'generic'
  }
  const reason: unknown =
    typeof error.payload === 'object' && error.payload !== null
      ? (error.payload as Record<string, unknown>)['reason']
      : undefined
  if (error.status === 404) {
    return reason === 'personal_disabled' ? 'disabled' : 'expired'
  }

  return error.status === 409 && reason === 'connection_limit' ? 'limit' : 'generic'
}

/** Vrai quand une sélection ne désigne rien : l'approbation attend au moins un projet ou un espace. */
export const isEmptySelection = (choices: ConsentChoices): boolean =>
  !choices.everything && choices.projects.length + choices.spaces.length === 0

/** La décision envoyée pour une approbation. */
export const approvalOf = (choices: ConsentChoices): ConsentDecision =>
  choices.everything
    ? { approve: true, access: choices.access }
    : {
        approve: true,
        access: choices.access,
        projects: [...choices.projects],
        spaces: [...choices.spaces],
      }
