// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { ExternalLink } from '@/components/ui/atoms/links/ExternalLink'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import classes from '@/pages/projects/tickets/view/development/Development.module.css'
import { PipelineBadge } from '@/pages/projects/tickets/view/development/PipelineBadge'
import type { DevelopmentMergeRequestsProps } from '@/pages/projects/tickets/view/development/development.types'
import {
  knownMergeRequestState,
  mergeRequestTone,
} from '@/pages/projects/tickets/view/development/development.utils'
import type { DevelopmentMergeRequest } from '@/types/gitlab/gitlab.types'
import { formatRelative } from '@/utils/date.utils'

/** Demandes de fusion liées au ticket : titre, numéro, état, branches et dernier pipeline. */
export const MergeRequestsList = ({
  mergeRequests,
}: DevelopmentMergeRequestsProps): ReactElement => {
  const { t } = useTranslation('gitlab')

  return (
    <section aria-labelledby="dev-merge-requests">
      <SectionTitle
        level={3}
        id="dev-merge-requests"
      >
        {t('development.mergeRequests.title', { count: mergeRequests.length })}
      </SectionTitle>
      <ul className={classes['list']}>
        {mergeRequests.map((mergeRequest: DevelopmentMergeRequest): ReactElement => (
          <li
            key={`${mergeRequest.linkId}:${mergeRequest.iid}`}
            className={classes['item']}
          >
            <span className={classes['line']}>
              <span className={classes['ref']}>{`!${mergeRequest.iid}`}</span>
              <ExternalLink href={mergeRequest.webUrl}>{mergeRequest.title}</ExternalLink>
              <StatusBadge tone={mergeRequestTone(mergeRequest.state)}>
                {t(
                  `development.mergeRequests.state.${knownMergeRequestState(mergeRequest.state) ?? 'unknown'}`,
                )}
              </StatusBadge>
              {mergeRequest.pipeline !== null && <PipelineBadge pipeline={mergeRequest.pipeline} />}
            </span>
            <span className={classes['meta']}>
              <code>{mergeRequest.sourceBranch}</code>
              {t('development.mergeRequests.towards')}
              <code>{mergeRequest.targetBranch}</code>
              <span>{mergeRequest.repository}</span>
              <time
                dateTime={mergeRequest.updatedAt}
                className="jl-tabular"
              >
                {formatRelative(mergeRequest.updatedAt)}
              </time>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
