// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { AuthLinks } from '@/components/ui/molecules/auth/AuthLinks'
import { AuthLayout } from '@/components/ui/organisms/layouts/AuthLayout'
import type { SsoNoticePageProps } from '@/pages/auth/sign-in/types'

/** Page neutre du retour de GitLab : demande transmise, ou connexion impossible, sans dire pourquoi. */
export const SsoNoticePage = ({ outcome, onBack }: SsoNoticePageProps): ReactElement => {
  const { t } = useTranslation('auth')
  const requested: boolean = outcome === 'request'

  return (
    <AuthLayout
      title={requested ? t('signIn.sso.request.title') : t('signIn.sso.refused.title')}
      lead={requested ? t('signIn.sso.request.lead') : t('signIn.sso.refused.lead')}
      headline={
        requested ? t('signIn.sso.side.headline') : t('authLayout.headline', { ns: 'common' })
      }
      tagline={requested ? t('signIn.sso.side.tagline') : t('authLayout.tagline', { ns: 'common' })}
    >
      {requested && <InlineAlert tone="info">{t('signIn.sso.request.notice')}</InlineAlert>}
      <AuthLinks
        autoFocusFirst
        links={[{ label: t('signIn.back'), onClick: onBack }]}
      />
    </AuthLayout>
  )
}
