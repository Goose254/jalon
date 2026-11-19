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

  // Les branches et les commits ne sont relus que pour les liens où ils comptent : zéro ne dit rien d'utile.
  const counts: string[] = [
    t('links.reconcile.mergeRequests', { count: report.result.mergeRequests }),
    t('links.reconcile.tags', { count: report.result.tags }),
    ...(report.result.branches > 0
      ? [t('links.reconcile.branches', { count: report.result.branches })]
      : []),
    ...(report.result.commits > 0
      ? [t('links.reconcile.commits', { count: report.result.commits })]
      : []),
  ]

  return (
    <InlineAlert tone="ok">
      {t('links.reconcile.done', {
        repository: report.repository,
        counts: new Intl.ListFormat('fr', { style: 'long', type: 'conjunction' }).format(counts),
      })}
    </InlineAlert>
  )
}
