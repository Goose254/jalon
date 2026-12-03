// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useCommentsQuery } from '@/hooks/issues/useIssueQueries'
import { useRelatedMutations } from '@/hooks/issues/useRelatedMutations'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import classes from '@/pages/projects/tickets/view/View.module.css'
import { CommentComposer } from '@/pages/projects/tickets/view/comments/CommentComposer'
import { CommentItem } from '@/pages/projects/tickets/view/comments/CommentItem'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { Comment, CommentPage } from '@/types/issues/related.types'

/** Commentaires du plus ancien au plus récent, avec « Charger plus » et, pour qui le peut, le champ d'ajout. */
export const CommentsSection = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, access } = context
  const query = useCommentsQuery(project.id, issue.number)
  const mutations = useRelatedMutations(project.id, issue.number)
  const [removeError, setRemoveError] = useState<Error | null>(null)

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
      <LoadingState
        variant="section"
        label={t('comments.loading')}
      />
    )
  }
  const comments: Comment[] = query.data.pages.flatMap(
    (page: CommentPage): Comment[] => page.comments,
  )

  return (
    <Box className={classes['stack']}>
      {comments.length === 0 ? (
        <p className={classes['empty']}>{t('comments.none')}</p>
      ) : (
        <ol className={classes['commentList']}>
          {comments.map((comment: Comment): ReactElement => (
            <li key={comment.id}>
              <CommentItem
                comment={comment}
                context={context}
                mutations={mutations}
                onRemoveError={setRemoveError}
              />
            </li>
          ))}
        </ol>
      )}
      {query.hasNextPage && (
        <SecondaryButton
          loading={query.isFetchingNextPage}
          onClick={(): void => void query.fetchNextPage()}
        >
          {t('comments.loadMore')}
        </SecondaryButton>
      )}
      {removeError !== null && <TicketError error={removeError} />}
      {access.comment && (
        <CommentComposer
          context={context}
          mutations={mutations}
        />
      )}
    </Box>
  )
}
