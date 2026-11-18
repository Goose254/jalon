// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { WebhookEvent } from '@jalon/shared'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useWebhookMutations } from '@/hooks/integrations/useWebhooks'
import { usePermissions } from '@/hooks/usePermissions'
import { WebhookForm } from '@/pages/projects/settings/webhooks/WebhookForm'
import { WebhookSecretDialog } from '@/pages/projects/settings/webhooks/WebhookSecretDialog'
import type {
  WebhookDialogProps,
  WebhookDraft,
  WebhookMissing,
} from '@/pages/projects/settings/webhooks/webhooks.types'
import { webhookNameSchema, webhookUrlSchema } from '@/schemas/integrations/integrations.schemas'
import type { Webhook, WebhookWithSecret } from '@/types/integrations/webhooks.types'

const draftOf = (webhook: Webhook | null): WebhookDraft => ({
  name: webhook?.name ?? '',
  url: webhook?.url ?? '',
  events: new Set<WebhookEvent>(webhook?.events ?? []),
  enabled: true,
})

/**
 * Création ou modification d'un webhook. À la création, une seconde boîte montre le secret de signature, une seule
 * fois ; en modification, seuls les champs changés partent.
 */
export const WebhookDialog = ({
  project,
  webhook,
  opened,
  onClose,
}: WebhookDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { create, update } = useWebhookMutations(project.id)
  const { hasInstancePermission } = usePermissions()
  const [draft, setDraft] = useState<WebhookDraft>(draftOf(webhook))
  const [missing, setMissing] = useState<WebhookMissing>(null)
  const [secret, setSecret] = useState<string | null>(null)
  const editing: boolean = webhook !== null
  const mutation = webhook === null ? create : update

  const close = (): void => {
    setDraft(draftOf(webhook))
    setMissing(null)
    create.reset()
    update.reset()
    onClose()
  }

  const submit = (): void => {
    if (mutation.isPending) {
      return
    }
    if (!webhookNameSchema.safeParse(draft.name).success) {
      return setMissing('name')
    }
    if (!webhookUrlSchema.safeParse(draft.url).success) {
      return setMissing('url')
    }
    if (draft.events.size === 0) {
      return setMissing('events')
    }
    setMissing(null)
    const events: WebhookEvent[] = [...draft.events]
    if (webhook === null) {
      return create.mutate(
        { name: draft.name.trim(), url: draft.url.trim(), events, enabled: draft.enabled },
        {
          onSuccess: (created: WebhookWithSecret): void => {
            setSecret(created.secret)
            create.reset()
            close()
          },
        },
      )
    }
    update.mutate(
      {
        id: webhook.id,
        change: {
          ...(draft.name.trim() !== webhook.name ? { name: draft.name.trim() } : {}),
          ...(draft.url.trim() !== webhook.url ? { url: draft.url.trim() } : {}),
          events,
        },
      },
      { onSuccess: close },
    )
  }

  return (
    <>
      <ConfirmDialog
        opened={opened}
        wide
        title={editing ? t('webhooks.dialog.editTitle') : t('webhooks.dialog.addTitle')}
        confirmLabel={editing ? t('common.save') : t('common.create')}
        loading={mutation.isPending}
        onConfirm={submit}
        onCancel={close}
      >
        <WebhookForm
          draft={draft}
          missing={missing}
          error={mutation.isError ? mutation.error : null}
          canOpenDestinations={hasInstancePermission('instance.integrations.manage')}
          editing={editing}
          onChange={setDraft}
          onSubmit={submit}
        />
      </ConfirmDialog>
      <WebhookSecretDialog
        secret={secret}
        onClose={(): void => setSecret(null)}
      />
    </>
  )
}
