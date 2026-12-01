// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { AuthLinks } from '@/components/ui/molecules/auth/AuthLinks'
import { AuthLayout } from '@/components/ui/organisms/layouts/AuthLayout'
import { useSsoLabel } from '@/pages/auth/hooks/useSsoLabel'
import type { SsoNoticePageProps } from '@/pages/auth/sign-in/types'

/**
 * Page du retour de GitLab : une phrase par classe d'issue. Une adresse qui a déjà un compte reçoit la même page
 * qu'une adresse inconnue (demande transmise) : rien ici ne dit si un compte existe.
 */
export const SsoNoticePage = ({ outcome, onBack }: SsoNoticePageProps): ReactElement => {
  const { t } = useTranslation('auth')
  const label: string = useSsoLabel()
  const requested: boolean = outcome === 'request'

  return (
    <AuthLayout
      title={t(`signIn.sso.${outcome}.title`)}
      lead={t(`signIn.sso.${outcome}.lead`, { label })}
      headline={
        requested ? t('signIn.sso.side.headline') : t('authLayout.headline', { ns: 'common' })
      }
      tagline={requested ? t('signIn.sso.side.tagline') : t('authLayout.tagline', { ns: 'common' })}
    >
      {requested && (
        <InlineAlert tone="info">{t('signIn.sso.request.notice', { label })}</InlineAlert>
      )}
      <AuthLinks
        autoFocusFirst
        links={[{ label: t('signIn.back'), onClick: onBack }]}
      />
    </AuthLayout>
  )
}
