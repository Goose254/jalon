// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useDestinationMutations } from '@/hooks/integrations/useWebhooks'
import classes from '@/pages/admin/integrations/Integrations.module.css'
import type { DestinationDialogProps } from '@/pages/admin/integrations/integrations.types'
import { IntegrationError } from '@/pages/integrations/IntegrationError'
import { integrationErrorKey } from '@/services/integrations/failure.utils'

const HOST_MAX: number = 260

/** Ajout d'un hôte à la liste des destinations : un hôte, un port facultatif, une seule étoile en tête au plus. */
export const DestinationDialog = ({ opened, onClose }: DestinationDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { add } = useDestinationMutations()
  const [host, setHost] = useState<string>('')
  const [missing, setMissing] = useState<boolean>(false)
  const hostFailure: boolean =
    add.isError &&
    ['host_invalid', 'host_private_network', 'destination_exists'].includes(
      integrationErrorKey(add.error),
    )

  const close = (): void => {
    setHost('')
    setMissing(false)
    add.reset()
    onClose()
  }

  const submit = (): void => {
    if (add.isPending) {
      return
    }
    if (host.trim() === '') {
      return setMissing(true)
    }
    setMissing(false)
    add.mutate(host.trim(), { onSuccess: close })
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={t('destinations.add.title')}
      confirmLabel={t('common.add')}
      loading={add.isPending}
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
        <InlineAlert tone="info">{t('destinations.add.help')}</InlineAlert>
        <TextField
          label={t('destinations.add.host')}
          hint={t('destinations.add.hint')}
          placeholder={t('destinations.add.placeholder')}
          autoComplete="off"
          maxLength={HOST_MAX}
          mono
          data-autofocus
          value={host}
          error={missing ? t('destinations.add.hostMissing') : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setHost(event.currentTarget.value)
          }
        />
        {add.isError && <IntegrationError error={add.error} />}
        {hostFailure && <p className={classes['note']}>{t('destinations.add.examples')}</p>}
      </form>
    </ConfirmDialog>
  )
}
