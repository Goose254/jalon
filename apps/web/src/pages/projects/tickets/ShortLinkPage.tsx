// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useParams } from 'react-router'
import { parseIssueKey } from '@jalon/shared'

// -- Imports internes --
import { PageLoader } from '@/components/ui/molecules/feedback/PageLoader'
import { useIssueByKeyQuery } from '@/hooks/issues/useIssueQueries'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { TicketNotFound } from '@/pages/projects/tickets/shared/TicketNotFound'
import { ticketPath } from '@/router/constants'
import { statusOf } from '@/services/api/error.utils'

/**
 * Lien court `/t/ABC-12` : résout la clé par l'API puis redirige vers le ticket. Une clé mal formée, inconnue
 * ou illisible mène à la même page « introuvable ».
 */
export const ShortLinkPage = (): ReactElement => {
  const { t } = useTranslation('tickets')
  const { key = '' } = useParams()
  const valid: boolean = parseIssueKey(key) !== null
  const query = useIssueByKeyQuery(valid ? key : '')

  if (!valid || (query.isError && [400, 403, 404].includes(statusOf(query.error) ?? 0))) {
    return <TicketNotFound />
  }
  if (query.isError) {
    return (
      <ProjectFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }
  if (query.data === undefined) {
    return (
      <>
        <PageLoader />
        <span className="jl-sr-only">{t('shortLink.loading')}</span>
      </>
    )
  }

  return (
    <Navigate
      to={ticketPath(query.data.projectId, query.data.number)}
      replace
    />
  )
}
