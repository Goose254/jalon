// -- Imports bibliothèques --
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { useInstanceName } from '@/hooks/useInstance'
import type { SignInCopy, SignInView } from '@/pages/auth/sign-in/types'

/** Titre, introduction et panneau d'identité de l'écran de connexion affiché. */
export const useSignInCopy = (view: SignInView): SignInCopy => {
  const { t } = useTranslation('auth')
  const name: string = useInstanceName(t('shell.appName', { ns: 'common' }))

  if (view.name === 'credentials') {
    return {
      title: t('signIn.title'),
      lead: t('signIn.lead', { name }),
      headline: t('authLayout.headline', { ns: 'common' }),
      tagline: t('authLayout.tagline', { ns: 'common' }),
    }
  }
  if (view.factor === 'recovery') {
    return {
      title: t('signIn.second.recovery.title'),
      lead: t('signIn.second.recovery.lead'),
      headline: t('signIn.second.recovery.side.headline'),
      tagline: t('signIn.second.recovery.side.tagline'),
    }
  }

  return {
    title: t('signIn.second.title'),
    lead: view.factor === 'totp' ? t('signIn.second.totp.lead') : t('signIn.second.passkey.lead'),
    headline: t('signIn.second.side.headline'),
    tagline: t('signIn.second.side.tagline'),
  }
}
