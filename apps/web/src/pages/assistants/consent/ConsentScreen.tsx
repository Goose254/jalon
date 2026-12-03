// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { Navigate } from 'react-router'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { isUnauthorized, useSession } from '@/hooks/useSession'
import { ConsentFailure } from '@/pages/assistants/consent/ConsentFailure'
import { ConsentForm } from '@/pages/assistants/consent/ConsentForm'
import { failureOf } from '@/pages/assistants/consent/consent.utils'
import type { ConsentFailureReason, ConsentScreenProps } from '@/pages/assistants/consent/types'
import { useConsentRequest } from '@/pages/assistants/consent/useConsentRequest'
import { ROUTES } from '@/router/constants'
import { rememberConsent } from '@/utils/consentReturn.utils'

/**
 * Charge la demande et la personne connectée. Sans session complète, la demande est retenue dans l'onglet et la personne
 * part à la connexion habituelle (mot de passe et second facteur, clé d'accès ou fournisseur d'identité), qui la ramène
 * ici. Une demande introuvable a expiré, déjà reçu une réponse ou appartient à un autre navigateur.
 */
export const ConsentScreen = ({ requestId }: ConsentScreenProps): ReactElement => {
  const session = useSession()
  const request = useConsentRequest(requestId)
  const [failure, setFailure] = useState<ConsentFailureReason | null>(null)

  if (isUnauthorized(session.error) || isUnauthorized(request.error)) {
    rememberConsent(requestId)

    return (
      <Navigate
        to={ROUTES.signIn}
        replace
      />
    )
  }
  if (failure !== null) {
    return <ConsentFailure reason={failure} />
  }
  if (request.isError || session.isError) {
    return <ConsentFailure reason={failureOf(request.error ?? session.error)} />
  }
  if (request.isPending || session.isPending) {
    return <LoadingState variant="screen" />
  }

  return (
    <ConsentForm
      requestId={requestId}
      request={request.data}
      user={session.data}
      onFailure={setFailure}
    />
  )
}
