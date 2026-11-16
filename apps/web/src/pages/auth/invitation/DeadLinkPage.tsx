// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { AuthLinks } from '@/components/ui/molecules/auth/AuthLinks'
import { AuthLayout } from '@/components/ui/organisms/layouts/AuthLayout'
import { ROUTES } from '@/router/constants'

/** Page d'un lien mort : neutre, elle ne dit pas si le lien a expiré, a servi ou n'a jamais existé. */
export const DeadLinkPage = (): ReactElement => {
  const { t } = useTranslation('auth')
  const navigate: NavigateFunction = useNavigate()

  return (
    <AuthLayout
      title={t('invitation.dead.title')}
      lead={t('invitation.dead.lead')}
      headline={t('authLayout.headline', { ns: 'common' })}
      tagline={t('authLayout.tagline', { ns: 'common' })}
    >
      <AuthLinks
        autoFocusFirst
        links={[
          {
            label: t('invitation.dead.back'),
            onClick: (): void => void navigate(ROUTES.signIn, { replace: true }),
          },
        ]}
      />
    </AuthLayout>
  )
}
