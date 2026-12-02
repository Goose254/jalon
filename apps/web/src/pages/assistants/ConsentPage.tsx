// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

// -- Imports internes --
import { AuthLayout } from '@/components/ui/organisms/layouts/AuthLayout'
import { ConsentFailure } from '@/pages/assistants/consent/ConsentFailure'
import { ConsentScreen } from '@/pages/assistants/consent/ConsentScreen'
import { pageReason } from '@/pages/assistants/consent/consent.utils'
import { isRequestId } from '@/utils/consentReturn.utils'

/**
 * Écran de consentement d'un assistant, ouvert par la demande d'autorisation du serveur. L'adresse ne porte que
 * l'identifiant de la demande, ou la raison d'une demande refusée avant tout affichage (une seule, quelle que soit la
 * faute) : rien de ce que le client a envoyé n'y repasse.
 */
export const ConsentPage = (): ReactElement => {
  const { t } = useTranslation('auth')
  const [params] = useSearchParams()
  const requestId: string | null = params.get('demande')
  const error: string | null = params.get('erreur')

  return (
    <AuthLayout
      title={t('consent.title')}
      lead={t('consent.lead')}
      headline={t('consent.headline')}
      tagline={t('consent.tagline')}
    >
      {error !== null ? (
        <ConsentFailure reason={pageReason(error)} />
      ) : isRequestId(requestId) ? (
        <ConsentScreen requestId={requestId} />
      ) : (
        <ConsentFailure reason="expired" />
      )}
    </AuthLayout>
  )
}
