// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useServiceAccountMutations } from '@/hooks/integrations/useServiceAccounts'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { NewAccountDialogProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { IntegrationError } from '@/pages/integrations/IntegrationError'
import { serviceAccountPath } from '@/router/constants'
import { accountNameSchema } from '@/schemas/integrations/integrations.schemas'
import type { ServiceAccount } from '@/types/integrations/serviceAccounts.types'

const NAME_MAX: number = 120
const DESCRIPTION_MAX: number = 1000

/** Création d'un compte de service : un nom et une description ; la boîte dit ce qu'est un compte de service. */
export const NewAccountDialog = ({ opened, onClose }: NewAccountDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { create } = useServiceAccountMutations()
  const navigate = useNavigate()
  const [name, setName] = useState<string>('')
  const [description, setDescription] = useState<string>('')
  const [missing, setMissing] = useState<boolean>(false)

  const close = (): void => {
    setName('')
    setDescription('')
    setMissing(false)
    create.reset()
    onClose()
  }

  const submit = (): void => {
    if (create.isPending) {
      return
    }
    if (!accountNameSchema.safeParse(name).success) {
      return setMissing(true)
    }
    setMissing(false)
    const about: string = description.trim()
    create.mutate(
      { name: name.trim(), ...(about === '' ? {} : { description: about }) },
      {
        onSuccess: (account: ServiceAccount): void => {
          close()
          void navigate(serviceAccountPath(account.id))
        },
      },
    )
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={t('accounts.create.title')}
      confirmLabel={t('common.create')}
      loading={create.isPending}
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
        <InlineAlert tone="info">{t('accounts.create.help')}</InlineAlert>
        <TextField
          label={t('accounts.create.name')}
          autoComplete="off"
          maxLength={NAME_MAX}
          data-autofocus
          value={name}
          error={missing ? t('accounts.create.nameMissing') : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setName(event.currentTarget.value)
          }
        />
        <TextAreaField
          label={t('accounts.create.description')}
          hint={t('accounts.create.descriptionHint')}
          maxLength={DESCRIPTION_MAX}
          value={description}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
            setDescription(event.currentTarget.value)
          }
        />
        {create.isError && (
          <Box>
            <IntegrationError error={create.error} />
          </Box>
        )}
      </form>
    </ConfirmDialog>
  )
}
