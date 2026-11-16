// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement, SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { PasswordField } from '@/components/ui/atoms/fields/PasswordField'
import classes from '@/pages/account/security/Security.module.css'
import type { CurrentPasswordFormProps } from '@/pages/account/security/types'

/** Demande le mot de passe actuel : la touche Entrée valide, l'échec est annoncé au-dessus du champ. */
export const CurrentPasswordForm = ({
  lead,
  value,
  onChange,
  onSubmit,
  failure,
  children,
}: CurrentPasswordFormProps): ReactElement => {
  const { t } = useTranslation('account')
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
      {children}
    </form>
  )
}
