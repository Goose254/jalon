// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useDestinationMutations } from '@/hooks/integrations/useWebhooks'
import classes from '@/pages/admin/integrations/Integrations.module.css'
import type { RemoveDestinationDialogProps } from '@/pages/admin/integrations/integrations.types'
import { IntegrationError } from '@/pages/integrations/IntegrationError'
import type { RemovedDestination } from '@/types/integrations/webhooks.types'

/**
 * Retrait d'une destination : les webhooks qui visent cet hôte sont désactivés. La boîte le dit avant, puis donne
 * le nombre de webhooks désactivés une fois le retrait fait.
 */
export const RemoveDestinationDialog = ({
  destination,
  opened,
  onClose,
}: RemoveDestinationDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { remove } = useDestinationMutations()
  const [result, setResult] = useState<RemovedDestination | null>(null)

  const close = (): void => {
    setResult(null)
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('destinations.remove.title', { host: destination?.host ?? '' })}
      confirmLabel={t('destinations.remove.confirm')}
      cancelLabel={result === null ? undefined : t('common.close')}
      hideConfirm={result !== null}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (destination !== null && !remove.isPending) {
          remove.mutate(destination.id, {
            onSuccess: (removed: RemovedDestination): void => setResult(removed),
          })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        {result === null ? (
          <p className={classes['note']}>{t('destinations.remove.text')}</p>
        ) : (
          <InlineAlert tone={result.disabledWebhooks > 0 ? 'warn' : 'ok'}>
            {t('destinations.remove.done', { count: result.disabledWebhooks })}
          </InlineAlert>
        )}
        {remove.isError && <IntegrationError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
