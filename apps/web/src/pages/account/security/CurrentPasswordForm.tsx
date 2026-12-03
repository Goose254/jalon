// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement, SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { PasswordField } from '@/components/ui/atoms/fields/PasswordField'
import { useReauth } from '@/hooks/account/useReauth'
import { ReauthProviderButton } from '@/pages/account/security/ReauthProviderButton'
import classes from '@/pages/account/security/Security.module.css'
import type { CurrentPasswordFormProps } from '@/pages/account/security/types'

/**
 * Demande la preuve de présence : rien à saisir quand l'authentification récente de la session est valable, sinon le
 * mot de passe actuel (la touche Entrée valide) ou, à la place, un passage chez le fournisseur de connexion unique.
 * L'échec est annoncé au-dessus du champ.
 */
export const CurrentPasswordForm = ({
  lead,
  value,
  onChange,
  onSubmit,
  failure,
  passwordOnly = false,
  children,
}: CurrentPasswordFormProps): ReactElement => {
  const { t } = useTranslation('account')
  const reauth = useReauth()
  const recent: boolean = reauth.recent && !passwordOnly
  const withProvider: boolean = reauth.provider && !passwordOnly && !recent
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    onSubmit()
  }

  return (
    <form
      noValidate
      className={classes['dialog']}
      onSubmit={handleSubmit}
    >
      <p className={classes['dialogLead']}>{lead}</p>
      {failure && <InlineAlert tone="danger">{failure}</InlineAlert>}
      {recent && <InlineAlert tone="ok">{t('reauth.recent')}</InlineAlert>}
      {!recent && (reauth.passwordSet || passwordOnly) && (
        <PasswordField
          autoFocus
          autoComplete="current-password"
          label={t('currentPassword.label')}
          value={value}
          error={failure !== null}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            onChange(event.currentTarget.value)
          }
        />
      )}
      {withProvider && (
        <Box className={classes['alternative']}>
          <p className={classes['note']}>
            {reauth.passwordSet ? t('reauth.or') : t('reauth.noPassword')}
          </p>
          <ReauthProviderButton />
        </Box>
      )}
      {children}
    </form>
  )
}
