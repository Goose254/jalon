// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useRevokeAssistant, useUserAssistants } from '@/hooks/assistants/useAssistantQueries'
import classes from '@/pages/admin/users/Users.module.css'
import type { UserAssistantsSectionProps } from '@/pages/admin/users/users.types'
import type { ConnectedAssistant } from '@/types/assistants/assistants.types'
import { scopeLabel } from '@/utils/assistantScope.utils'
import { formatRelative } from '@/utils/date.utils'

/**
 * Assistants connectés d'un compte : le nom déclaré par l'application, ce que la personne a permis, la dernière
 * utilisation, et la révocation, immédiate. « Révoquer toutes les sessions » les révoque aussi.
 */
export const UserAssistantsSection = ({
  userId,
  locked,
}: UserAssistantsSectionProps): ReactElement => {
  const { t } = useTranslation('admin')
  const query = useUserAssistants(userId)
  const revoke = useRevokeAssistant(userId)
  const [target, setTarget] = useState<ConnectedAssistant | null>(null)
  const assistants: ConnectedAssistant[] = query.data ?? []
  const nameOf = (assistant: ConnectedAssistant): string =>
    assistant.clientName ?? t('detail.assistants.unnamed')

  const columns: DataTableColumn<ConnectedAssistant>[] = [
    { key: 'client', header: t('detail.assistants.client'), render: nameOf },
    {
      key: 'access',
      header: t('detail.assistants.access'),
      nowrap: true,
      render: (assistant: ConnectedAssistant): string =>
        t(`detail.assistants.accessValue.${assistant.access}`),
    },
    {
      key: 'scope',
      header: t('detail.assistants.scope'),
      render: (assistant: ConnectedAssistant): string =>
        scopeLabel(assistant.limits, {
          all: t('detail.assistants.scopeAll'),
          removed: t('detail.assistants.scopeRemoved'),
        }),
    },
    {
      key: 'used',
      header: t('detail.assistants.used'),
      nowrap: true,
      muted: true,
      render: (assistant: ConnectedAssistant): string =>
        assistant.lastUsedAt === null
          ? t('detail.assistants.never')
          : formatRelative(assistant.lastUsedAt),
    },
    {
      key: 'revoke',
      header: <span className="jl-sr-only">{t('detail.assistants.revoke')}</span>,
      align: 'right',
      render: (assistant: ConnectedAssistant): ReactElement => (
        <DangerButton
          size="sm"
          aria-label={t('detail.assistants.revokeLabel', { name: nameOf(assistant) })}
          disabled={revoke.isPending}
          onClick={(): void => setTarget(assistant)}
        >
          {t('detail.assistants.revoke')}
        </DangerButton>
      ),
    },
  ]

  return (
    <section className={classes['section']}>
      <SectionTitle level={3}>
        {t('detail.assistants.title', { count: assistants.length })}
      </SectionTitle>
      {(query.isError || revoke.isError) && (
        <InlineAlert tone="danger">{t('detail.assistants.failed')}</InlineAlert>
      )}
      <DataTable
        columns={
          locked
            ? columns.filter(
                (column: DataTableColumn<ConnectedAssistant>): boolean => column.key !== 'revoke',
              )
            : columns
        }
        rows={assistants}
        getRowKey={(assistant: ConnectedAssistant): string => assistant.id}
        caption={t('detail.assistants.caption')}
        density="compact"
        emptyState={<p className={classes['muted']}>{t('detail.assistants.empty')}</p>}
      />
      <ConfirmDialog
        opened={target !== null}
        tone="danger"
        title={t('detail.assistants.dialog.title', {
          name: target === null ? '' : nameOf(target),
        })}
        confirmLabel={t('detail.assistants.dialog.confirm')}
        loading={revoke.isPending}
        onConfirm={(): void => {
          if (target !== null) {
            revoke.mutate(target, { onSettled: (): void => setTarget(null) })
          }
        }}
        onCancel={(): void => setTarget(null)}
      >
        <p>{t('detail.assistants.dialog.lead')}</p>
      </ConfirmDialog>
    </section>
  )
}
