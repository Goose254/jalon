// -- Imports bibliothèques --
import { useMutation, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { decideConsent } from '@/services/assistants/assistants.service'
import type { ConsentDecision, ConsentOutcome } from '@/types/assistants/assistants.types'

/**
 * La décision de la personne. Une réponse rend l'adresse du client : le navigateur y part aussitôt, avec le code ou le
 * refus ; l'écran reste en attente jusqu'au départ.
 */
export const useConsentDecision = (
  requestId: string,
): UseMutationResult<ConsentOutcome, Error, ConsentDecision> =>
  useMutation<ConsentOutcome, Error, ConsentDecision>({
    mutationFn: (decision: ConsentDecision): Promise<ConsentOutcome> =>
      decideConsent(requestId, decision),
    onSuccess: (outcome: ConsentOutcome): void => {
      window.location.assign(outcome.redirect)
    },
  })
