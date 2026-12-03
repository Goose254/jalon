// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAccountMutation } from '@/hooks/account/useAccountMutation'
import classes from '@/pages/account/security/Security.module.css'
import type { PasskeyRenameDialogProps } from '@/pages/account/security/types'
import { renamePasskey } from '@/services/account/profile.service'

/** Longueur maximale du nom d'une clé d'accès, celle que le serveur accepte. */
const NAME_MAX: number = 100

/** Renommage d'une clé d'accès : un nom pour la reconnaître dans la liste ; aucun mot de passe n'est redemandé, un nom n'ouvre rien. */
export const PasskeyRenameDialog = ({
  id,
  name,
  onClose,
  onDone,
}: PasskeyRenameDialogProps): ReactElement => {
  const { t } = useTranslation('account')
  const [value, setValue] = useState<string>(name)
  const mutation = useAccountMutation((next: string): Promise<void> => renamePasskey(id, next))
  const trimmed: string = value.trim()

  const submit = (): void => {
    if (trimmed !== '') {
      mutation.mutate(trimmed, { onSuccess: onDone })
    }
  }
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    submit()
  }

  return (
    <ConfirmDialog
      opened
      title={t('passkeys.renameDialog.title')}
      confirmLabel={t('passkeys.renameDialog.confirm')}
      confirmDisabled={trimmed === ''}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={onClose}
    >
      <form
        noValidate
        className={classes['dialog']}
        onSubmit={handleSubmit}
      >
        <p className={classes['dialogLead']}>{t('passkeys.renameDialog.lead')}</p>
        {mutation.isError && (
          <InlineAlert tone="danger">{t('passkeys.renameDialog.failed')}</InlineAlert>
        )}
        <TextField
          autoFocus
          label={t('passkeys.renameDialog.name')}
          maxLength={NAME_MAX}
          value={value}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setValue(event.currentTarget.value)
          }
        />
      </form>
    </ConfirmDialog>
  )
}
