// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardRow } from '@/components/ui/molecules/cards/CardRow'
import { EmailChangeDialog } from '@/pages/account/profile/EmailChangeDialog'
import classes from '@/pages/account/profile/Profile.module.css'
import type { EmailCardProps } from '@/pages/account/profile/types'
import { useAuthMethods } from '@/pages/auth/hooks/useAuthMethods'

/**
 * Adresse e-mail. Le changement passe par le mot de passe actuel et un lien envoyé à la nouvelle adresse ; il n'est
 * pas offert sans serveur de courrier ni à un compte sans mot de passe, et la carte dit alors qui peut le faire.
 */
export const EmailCard = ({ profile, confirmation }: EmailCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const methods = useAuthMethods()
  const [open, setOpen] = useState<boolean>(false)
  const label: string = methods.data?.ssoLabel ?? ''

  return (
    <Card
      title={t('profile.email.title')}
      description={t('profile.email.description')}
    >
      {confirmation !== null && (
        <Box className={classes['notice']}>
          <InlineAlert tone={confirmation === 'done' ? 'ok' : 'danger'}>
            {confirmation === 'done'
              ? t('profile.email.confirmed')
              : t('profile.email.confirmFailed')}
          </InlineAlert>
        </Box>
      )}
      <CardRow
        label={profile.email}
        action={
          profile.emailChange === 'available' ? (
            <DefaultButton
              size="sm"
              aria-label={t('profile.email.changeLabel')}
              onClick={(): void => setOpen(true)}
            >
              {t('profile.email.change')}
            </DefaultButton>
          ) : undefined
        }
      />
      {profile.emailChange !== 'available' && (
        <Box className={classes['stackNote']}>
          <p className={classes['note']}>
            {profile.emailChange === 'mail_unconfigured'
              ? t('profile.email.mailUnconfigured')
              : t('profile.email.noPassword')}
          </p>
        </Box>
      )}
      {profile.signIn.provider.linked && (
        <Box className={classes['stackNote']}>
          <p className={classes['note']}>
            {label === ''
              ? t('profile.email.providerStaysGeneric')
              : t('profile.email.providerStays', { label })}
          </p>
        </Box>
      )}
      {open && <EmailChangeDialog onClose={(): void => setOpen(false)} />}
    </Card>
  )
}
