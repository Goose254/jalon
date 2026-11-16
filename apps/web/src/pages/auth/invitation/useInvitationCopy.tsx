// -- Imports bibliothèques --
import { useTranslation, Trans } from 'react-i18next'

// -- Imports internes --
import type { InvitationCopy, InvitationStage } from '@/pages/auth/invitation/types'
import type { Invitation } from '@/types/auth/enrollment.types'

/** Titre et introduction de l'écran d'activation affiché, avec le vocabulaire de la réinitialisation si le lien en est une. */
export const useInvitationCopy = (
  stage: InvitationStage,
  invitation: Invitation,
): InvitationCopy => {
  const { t } = useTranslation('auth')
  const reset: boolean = invitation.purpose === 'reset'
  const email: string = invitation.email

  switch (stage.name) {
    case 'method':
      return {
        title: t('invitation.method.title'),
        lead: (
          <Trans
            t={t}
            i18nKey="invitation.method.lead"
            values={{ email }}
            components={{ b: <b /> }}
          />
        ),
      }
    case 'password':
      return {
        title: reset ? t('invitation.password.titleReset') : t('invitation.password.title'),
        lead: reset ? (
          <Trans
            t={t}
            i18nKey="invitation.password.leadReset"
            values={{ email }}
            components={{ b: <b /> }}
          />
        ) : (
          t('invitation.password.lead')
        ),
      }
    case 'factor':
      return { title: t('invitation.factor.title'), lead: t('invitation.factor.lead') }
    case 'totp':
      return { title: t('invitation.totp.title'), lead: t('invitation.totp.lead') }
    case 'passkey':
      return { title: t('invitation.passkey.title'), lead: t('invitation.passkey.lead') }
    case 'codes':
      return {
        title: t('invitation.codes.title'),
        lead: (
          <Trans
            t={t}
            i18nKey="invitation.codes.lead"
            components={{ b: <b /> }}
          />
        ),
      }
  }
}
