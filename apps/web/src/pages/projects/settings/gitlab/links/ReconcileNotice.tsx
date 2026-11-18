// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import type { ReconcileNoticeProps } from '@/pages/projects/settings/gitlab/links/links.types'

/** Où en est la dernière resynchronisation : en cours, refusée (limite de débit comprise) ou terminée avec ses comptes. */
export const ReconcileNotice = ({
  report,
  pending,
  error,
}: ReconcileNoticeProps): ReactElement | null => {
  const { t } = useTranslation('gitlab')

  if (pending !== null) {
    return (
      <InlineAlert tone="info">{t('links.reconcile.pending', { repository: pending })}</InlineAlert>
    )
  }
  if (error !== null) {
    return <GitlabError error={error} />
  }
  if (report === null) {
    return null
  }

  return (
    <InlineAlert tone="ok">
      {t('links.reconcile.done', {
        repository: report.repository,
        mergeRequests: t('links.reconcile.mergeRequests', { count: report.result.mergeRequests }),
        tags: t('links.reconcile.tags', { count: report.result.tags }),
      })}
    </InlineAlert>
  )
}
