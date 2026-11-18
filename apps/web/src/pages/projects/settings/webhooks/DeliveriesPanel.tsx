// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { SidePanel } from '@/components/ui/organisms/overlays/SidePanel'
import { useDeliveriesQuery, useWebhookMutations } from '@/hooks/integrations/useWebhooks'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { IntegrationError } from '@/pages/integrations/IntegrationError'
import { DeliveriesTable } from '@/pages/projects/settings/webhooks/DeliveriesTable'
import classes from '@/pages/projects/settings/webhooks/Webhooks.module.css'
import type { DeliveriesPanelProps } from '@/pages/projects/settings/webhooks/webhooks.types'
import type { WebhookDelivery } from '@/types/integrations/webhooks.types'

/**
 * Dernières livraisons d'un webhook (cent au plus), avec le rejeu d'une livraison abandonnée. Deux phrases disent
 * ce qui se passe en cas d'échec : essais espacés, puis désactivation automatique.
 */
export const DeliveriesPanel = ({
  projectId,
  webhook,
  onClose,
}: DeliveriesPanelProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const query = useDeliveriesQuery(projectId, webhook?.id ?? null)
  const { replay } = useWebhookMutations(projectId)
  const [replayed, setReplayed] = useState<boolean>(false)

  const submit = (delivery: WebhookDelivery): void => {
    if (webhook === null || replay.isPending) {
      return
    }
    setReplayed(false)
    replay.mutate(
      { webhookId: webhook.id, deliveryId: delivery.id },
      { onSuccess: (): void => setReplayed(true) },
    )
  }

  let content: ReactElement
  if (query.isError) {
    content = <IntegrationError error={query.error} />
  } else if (query.data === undefined) {
    content = <TableSkeleton rows={3} />
  } else if (query.data.length === 0) {
    content = (
      <EmptyState
        title={t('deliveries.empty.title')}
        description={t('deliveries.empty.text')}
      />
    )
  } else {
    content = (
      <DeliveriesTable
        deliveries={query.data}
        replaying={replay.isPending ? (replay.variables?.deliveryId ?? null) : null}
        onReplay={submit}
      />
    )
  }

  return (
    <SidePanel
      opened={webhook !== null}
      onClose={(): void => {
        setReplayed(false)
        replay.reset()
        onClose()
      }}
      title={t('deliveries.title', { name: webhook?.name ?? '' })}
      header={
        <SectionTitle level={2}>
          {t('deliveries.title', { name: webhook?.name ?? '' })}
        </SectionTitle>
      }
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('deliveries.explain')}</p>
        <Box>
          <DefaultButton
            size="sm"
            loading={query.isFetching}
            leftSection={<Icon name="chevR" />}
            onClick={(): void => void query.refetch()}
          >
            {t('deliveries.refresh')}
          </DefaultButton>
        </Box>
        {replayed && <InlineAlert tone="ok">{t('deliveries.replayed')}</InlineAlert>}
        {replay.isError && <IntegrationError error={replay.error} />}
        {content}
      </Box>
    </SidePanel>
  )
}
