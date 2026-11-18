// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { WEBHOOK_MAX_PER_PROJECT } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { Card } from '@/components/ui/molecules/cards/Card'
import { useWebhookMutations, useWebhooksQuery } from '@/hooks/integrations/useWebhooks'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { IntegrationError } from '@/pages/integrations/IntegrationError'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import { DeleteWebhookDialog } from '@/pages/projects/settings/webhooks/DeleteWebhookDialog'
import { DeliveriesPanel } from '@/pages/projects/settings/webhooks/DeliveriesPanel'
import { RotateSecretDialog } from '@/pages/projects/settings/webhooks/RotateSecretDialog'
import { WebhookDialog } from '@/pages/projects/settings/webhooks/WebhookDialog'
import classes from '@/pages/projects/settings/webhooks/Webhooks.module.css'
import { WebhooksTable } from '@/pages/projects/settings/webhooks/WebhooksTable'
import type { WebhooksSectionProps } from '@/pages/projects/settings/webhooks/webhooks.types'
import type { Webhook } from '@/types/integrations/webhooks.types'

/** Webhooks du projet : la liste, la création, l'état de chacun et ses livraisons. */
export const WebhooksSection = ({ project }: WebhooksSectionProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const query = useWebhooksQuery(project.id)
  const { update, test } = useWebhookMutations(project.id)
  const form = useDialogTarget<Webhook>()
  const rotation = useDialogTarget<Webhook>()
  const removal = useDialogTarget<Webhook>()
  const [deliveries, setDeliveries] = useState<Webhook | null>(null)
  const [tested, setTested] = useState<string | null>(null)
  const full: boolean = (query.data?.length ?? 0) >= WEBHOOK_MAX_PER_PROJECT

  const sendTest = (webhook: Webhook): void => {
    setTested(null)
    test.mutate(webhook.id, {
      onSuccess: (): void => {
        setTested(webhook.name)
        setDeliveries(webhook)
      },
    })
  }

  let content: ReactElement
  if (query.isError) {
    content = (
      <Box className={classes['padded']}>
        <IntegrationError error={query.error} />
      </Box>
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton rows={2} />
  } else {
    content = (
      <WebhooksTable
        webhooks={query.data}
        onEdit={(webhook: Webhook): void => form.open(webhook)}
        onToggle={(webhook: Webhook): void =>
          update.mutate({ id: webhook.id, change: { enabled: !webhook.enabled } })
        }
        onTest={sendTest}
        onRotate={(webhook: Webhook): void => rotation.open(webhook)}
        onDeliveries={(webhook: Webhook): void => setDeliveries(webhook)}
        onDelete={(webhook: Webhook): void => removal.open(webhook)}
      />
    )
  }

  return (
    <Box className={classes['stack']}>
      <Card
        title={t('webhooks.title')}
        description={t('webhooks.description')}
        action={
          <PrimaryButton
            size="sm"
            leftSection={<Icon name="plus" />}
            disabled={full}
            title={full ? t('webhooks.limit', { max: WEBHOOK_MAX_PER_PROJECT }) : undefined}
            onClick={(): void => form.open()}
          >
            {t('webhooks.add')}
          </PrimaryButton>
        }
      >
        {(full || update.isError || test.isError || tested !== null) && (
          <Box className={classes['padded']}>
            {full && (
              <InlineAlert tone="info">
                {t('webhooks.limit', { max: WEBHOOK_MAX_PER_PROJECT })}
              </InlineAlert>
            )}
            {update.isError && <IntegrationError error={update.error} />}
            {test.isError && <IntegrationError error={test.error} />}
            {tested !== null && (
              <InlineAlert tone="ok">{t('webhooks.tested', { name: tested })}</InlineAlert>
            )}
          </Box>
        )}
        {content}
      </Card>
      <WebhookDialog
        key={form.item?.id ?? 'new'}
        project={project}
        webhook={form.item}
        opened={form.opened}
        onClose={form.close}
      />
      <RotateSecretDialog
        projectId={project.id}
        webhook={rotation.item}
        opened={rotation.opened}
        onClose={rotation.close}
      />
      <DeleteWebhookDialog
        projectId={project.id}
        webhook={removal.item}
        opened={removal.opened}
        onClose={removal.close}
      />
      <DeliveriesPanel
        projectId={project.id}
        webhook={deliveries}
        onClose={(): void => setDeliveries(null)}
      />
    </Box>
  )
}
