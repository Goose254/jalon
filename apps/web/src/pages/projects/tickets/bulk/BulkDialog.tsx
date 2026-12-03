// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useBulkAction } from '@/hooks/issues/useIssueActions'
import { BulkFields } from '@/pages/projects/tickets/bulk/BulkFields'
import { BulkSummary } from '@/pages/projects/tickets/bulk/BulkSummary'
import type { BulkDialogProps, BulkForm } from '@/pages/projects/tickets/bulk/bulk.types'
import { buildAction, EMPTY_FORM } from '@/pages/projects/tickets/bulk/bulk.utils'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import type { BulkResult } from '@/types/issues/actions.types'

/**
 * Fenêtre d'une action en lot. Un changement de statut se vérifie d'abord : les tickets qui ne peuvent pas le prendre
 * sont listés, et seront ignorés si la personne confirme. Le compte rendu final dit, ticket par ticket, ce qui est
 * fait, ignoré ou en échec.
 */
export const BulkDialog = ({
  project,
  scope,
  kind,
  target,
  onClose,
}: BulkDialogProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const run = useBulkAction(project.id)
  const [form, setForm] = useState<BulkForm>(EMPTY_FORM)
  const [preview, setPreview] = useState<BulkResult | null>(null)
  const [result, setResult] = useState<BulkResult | null>(null)
  const action = buildAction(kind, form)
  const checking: boolean = kind === 'status' && preview === null && result === null

  const submit = (): void => {
    if (action === null) {
      return
    }
    run.mutate(
      { ...target, action, ...(checking ? { dryRun: true } : {}) },
      {
        onSuccess: (response: BulkResult): void =>
          checking ? setPreview(response) : setResult(response),
      },
    )
  }

  return (
    <ConfirmDialog
      opened
      wide
      tone={kind === 'delete' && result === null ? 'danger' : 'default'}
      title={t('bulk.title', { action: t(`bulk.actions.${kind}`), count: target.ids.length })}
      confirmLabel={
        checking
          ? t('bulk.check')
          : preview !== null
            ? t('bulk.applyCount', { count: preview.summary.done })
            : t('bulk.apply')
      }
      cancelLabel={result === null ? undefined : t('bulk.close')}
      hideConfirm={result !== null}
      loading={run.isPending}
      confirmDisabled={action === null || (preview !== null && preview.summary.done === 0)}
      onCancel={onClose}
      onConfirm={submit}
    >
      {result === null && (
        <BulkFields
          project={project}
          scope={scope}
          kind={kind}
          form={form}
          onChange={(next: BulkForm): void => {
            setForm(next)
            setPreview(null)
          }}
        />
      )}
      {preview !== null && result === null && (
        <BulkSummary
          result={preview}
          preview
        />
      )}
      {result !== null && (
        <BulkSummary
          result={result}
          preview={false}
        />
      )}
      {run.isError && <TicketError error={run.error} />}
    </ConfirmDialog>
  )
}
