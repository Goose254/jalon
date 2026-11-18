// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { GITLAB_CONNECTION_NAME_MAX } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { PasswordField } from '@/components/ui/atoms/fields/PasswordField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useConnectionMutations } from '@/hooks/gitlab/useConnections'
import classes from '@/pages/admin/integrations/Integrations.module.css'
import { connectionFieldOf } from '@/pages/admin/integrations/connectionError.utils'
import type {
  ConnectionDialogProps,
  ConnectionField,
  ConnectionMissing,
} from '@/pages/admin/integrations/integrations.types'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import {
  connectionAddressSchema,
  connectionNameSchema,
  connectionTokenSchema,
} from '@/schemas/gitlab/gitlab.schemas'
import { gitlabErrorKey, type GitlabErrorKey } from '@/services/gitlab/gitlabFailure.utils'
import type { ConnectionChange } from '@/types/gitlab/gitlab.types'

/**
 * Création ou modification d'une connexion. Le jeton ne revient jamais dans le champ : en modification il est
 * facultatif et le jeton en place est gardé tant que le champ reste vide. Il est vidé dès l'envoi, que le serveur
 * accepte ou refuse la connexion, pour ne jamais rester dans la page.
 */
export const ConnectionDialog = ({
  connection,
  opened,
  onClose,
}: ConnectionDialogProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const { create, update } = useConnectionMutations()
  const [name, setName] = useState<string>(connection?.name ?? '')
  const [baseUrl, setBaseUrl] = useState<string>(connection?.baseUrl ?? '')
  const [token, setToken] = useState<string>('')
  const [missing, setMissing] = useState<ConnectionMissing>(null)
  const editing: boolean = connection !== null
  const mutation = connection === null ? create : update
  const key: GitlabErrorKey | null = mutation.isError ? gitlabErrorKey(mutation.error) : null
  const failedField: ConnectionField | null = key === null ? null : connectionFieldOf(key)

  const close = (): void => {
    setName(connection?.name ?? '')
    setBaseUrl(connection?.baseUrl ?? '')
    setToken('')
    setMissing(null)
    create.reset()
    update.reset()
    onClose()
  }

  const submit = (): void => {
    if (mutation.isPending) {
      return
    }
    const cleanName: string = name.trim()
    const cleanUrl: string = baseUrl.trim()
    if (!connectionNameSchema.safeParse(cleanName).success) {
      return setMissing('name')
    }
    if (!connectionAddressSchema.safeParse(cleanUrl).success) {
      return setMissing('baseUrl')
    }
    const filled: boolean = token !== ''
    if ((!editing || filled) && !connectionTokenSchema.safeParse(token).success) {
      return setMissing('token')
    }
    setMissing(null)
    const secret: string = token.trim()
    setToken('')
    if (connection === null) {
      return create.mutate(
        { name: cleanName, baseUrl: cleanUrl, token: secret },
        { onSuccess: close },
      )
    }
    const change: ConnectionChange = {
      ...(cleanName !== connection.name ? { name: cleanName } : {}),
      ...(cleanUrl !== connection.baseUrl ? { baseUrl: cleanUrl } : {}),
      ...(filled ? { token: secret } : {}),
    }
    if (Object.keys(change).length === 0) {
      return close()
    }
    update.mutate({ id: connection.id, change }, { onSuccess: close })
  }

  const fieldError = (field: ConnectionField): string | undefined => {
    if (missing === field) {
      return t(`admin.dialog.${field}Missing`)
    }
    if (failedField !== field || key === null) {
      return undefined
    }
    if (key === 'connection_in_use') {
      return t('admin.dialog.addressLocked')
    }

    return t(`errors.${key}`)
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={editing ? t('admin.dialog.editTitle') : t('admin.dialog.addTitle')}
      confirmLabel={editing ? t('common.save') : t('common.add')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <form
        className={classes['form']}
        noValidate
        autoComplete="off"
        onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
          event.preventDefault()
          submit()
        }}
      >
        <InlineAlert tone="info">{t('admin.dialog.help')}</InlineAlert>
        <TextField
          label={t('admin.dialog.name')}
          autoComplete="off"
          maxLength={GITLAB_CONNECTION_NAME_MAX}
          data-autofocus
          value={name}
          error={missing === 'name' ? t('admin.dialog.nameMissing') : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setName(event.currentTarget.value)
          }
        />
        <TextField
          label={t('admin.dialog.baseUrl')}
          hint={t('admin.dialog.baseUrlHint')}
          placeholder={t('admin.dialog.baseUrlPlaceholder')}
          autoComplete="off"
          type="url"
          value={baseUrl}
          error={fieldError('baseUrl')}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setBaseUrl(event.currentTarget.value)
          }
        />
        <PasswordField
          label={t('admin.dialog.token')}
          hint={
            connection === null
              ? t('admin.dialog.tokenHint')
              : t('admin.dialog.tokenEditHint', { hint: connection.tokenHint })
          }
          autoComplete="new-password"
          value={token}
          error={fieldError('token')}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setToken(event.currentTarget.value)
          }
        />
        {mutation.isError && failedField === null && <GitlabError error={mutation.error} />}
        {mutation.isError && failedField === 'token' && (
          <Box className={classes['note']}>{t('admin.dialog.tokenCleared')}</Box>
        )}
      </form>
    </ConfirmDialog>
  )
}
