// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { useAccountMutation } from '@/hooks/account/useAccountMutation'
import { useAuthMethods } from '@/pages/auth/hooks/useAuthMethods'
import { goToProvider, startIdentityReauth } from '@/services/account/identity.service'

/**
 * Bouton qui envoie la personne confirmer son identité chez le fournisseur de connexion unique : le navigateur y
 * repart, puis revient sur cette page. Le serveur lui demande de se ré-authentifier, sans réutiliser sa session chez lui.
 */
export const ReauthProviderButton = (): ReactElement => {
  const { t } = useTranslation('account')
  const methods = useAuthMethods()
  const start = useAccountMutation(startIdentityReauth, { secret: true })

  return (
    <SecondaryButton
      loading={start.isPending || start.isSuccess}
      onClick={(): void => {
        // La promesse aboutit même si la carte se redessine entre-temps et retire ce bouton : le départ a toujours lieu.
        void start
          .mutateAsync(undefined)
          .then(goToProvider)
          .catch((): void => undefined)
      }}
    >
      {t('reauth.provider', { label: methods.data?.ssoLabel ?? '' })}
    </SecondaryButton>
  )
}
