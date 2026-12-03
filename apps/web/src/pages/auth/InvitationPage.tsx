// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { AuthLayout } from '@/components/ui/organisms/layouts/AuthLayout'
import { useAuthMethods } from '@/pages/auth/hooks/useAuthMethods'
import { DeadLinkPage } from '@/pages/auth/invitation/DeadLinkPage'
import { InvitationFlow } from '@/pages/auth/invitation/InvitationFlow'
import { fetchInvitation, invitationQueryKey } from '@/services/auth/enrollment.service'
import { classifyFailure } from '@/services/auth/failure.utils'
import type { Invitation } from '@/types/auth/enrollment.types'

/** Lecture du lien reçu, puis le parcours d'activation ; un lien mort ou expiré mène à une page neutre. */
export const InvitationPage = (): ReactElement => {
  const { t } = useTranslation('auth')
  const { token = '' } = useParams()
  const [dead, setDead] = useState<boolean>(false)
  const methods = useAuthMethods()
  const invitation: UseQueryResult<Invitation, Error> = useQuery<Invitation, Error>({
    queryKey: invitationQueryKey(token),
    queryFn: (): Promise<Invitation> => fetchInvitation(token),
    retry: false,
    // Le lien n'est lu qu'à l'ouverture : l'activation ne dépend pas d'une relecture au retour sur l'onglet.
    staleTime: Infinity,
  })

  if (dead || (invitation.isError && classifyFailure(invitation.error) === 'notFound')) {
    return <DeadLinkPage />
  }
  if (invitation.isPending || methods.isPending) {
    return <LoadingState variant="screen" />
  }
  if (invitation.isError) {
    return (
      <AuthLayout
        title={t('invitation.dead.title')}
        headline={t('authLayout.headline', { ns: 'common' })}
        tagline={t('authLayout.tagline', { ns: 'common' })}
      >
        <InlineAlert tone="danger">
          {classifyFailure(invitation.error) === 'throttled'
            ? t('errors.throttled')
            : t('invitation.loadFailed')}
        </InlineAlert>
        <DefaultButton onClick={(): void => void invitation.refetch()}>
          {t('invitation.retry')}
        </DefaultButton>
      </AuthLayout>
    )
  }

  return (
    <InvitationFlow
      token={token}
      invitation={invitation.data}
      gitlab={methods.data?.gitlab ?? false}
      onDead={(): void => setDead(true)}
    />
  )
}
