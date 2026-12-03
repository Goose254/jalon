// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { Document } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import { usePageCommentMutations } from '@/hooks/spaces/usePageMutations'
import { usePageCommentsQuery } from '@/hooks/spaces/usePageQueries'
import classes from '@/pages/spaces/page/Page.module.css'
import { CommentEditor } from '@/pages/spaces/page/comments/CommentEditor'
import { CommentItem } from '@/pages/spaces/page/comments/CommentItem'
import type { CommentsSectionProps } from '@/pages/spaces/page/comments/comments.types'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import type { CommentFilter, PageComment, PageCommentPage } from '@/types/spaces/spaces.types'

const FILTERS: readonly CommentFilter[] = ['all', 'open', 'resolved']

/** Commentaires du plus ancien au plus récent, filtre ouverts ou résolus, « Charger plus » et, pour qui le peut, le champ d'ajout. */
export const CommentsSection = ({ page, access, people }: CommentsSectionProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const query = usePageCommentsQuery(page.id)
  const mutations = usePageCommentMutations(page.id)
  const [filter, setFilter] = useState<CommentFilter>('all')
  const [failure, setFailure] = useState<Error | null>(null)
  const [round, setRound] = useState<number>(0)

  if (query.isError) {
    return (
      <SpaceFailure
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
  const all: PageComment[] = query.data.pages.flatMap(
    (chunk: PageCommentPage): PageComment[] => chunk.comments,
  )
  const shown: PageComment[] = all.filter(
    (comment: PageComment): boolean =>
      filter === 'all' || (filter === 'resolved' ? comment.resolved : !comment.resolved),
  )
  const options: SegmentedFilterOption[] = FILTERS.map(
    (choice: CommentFilter): SegmentedFilterOption => ({
      value: choice,
      label: t(`comments.filter.${choice}`),
    }),
  )

  return (
    <Box className={classes['stack']}>
      <SegmentedFilter
        options={options}
        value={filter}
        onChange={(value: string): void => setFilter(value as CommentFilter)}
        label={t('comments.filter.label')}
      />
      {shown.length === 0 ? (
        <p className={classes['note']}>
          {all.length === 0 ? t('comments.none') : t('comments.noneFiltered')}
        </p>
      ) : (
        <ol className={classes['commentList']}>
          {shown.map((comment: PageComment): ReactElement => (
            <li key={comment.id}>
              <CommentItem
                comment={comment}
                pageId={page.id}
                access={access}
                people={people}
                mutations={mutations}
                onFailure={setFailure}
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
      {failure !== null && <SpaceError error={failure} />}
      {access.comment && (
        <Box className={classes['composer']}>
          <SectionTitle level={3}>{t('comments.add')}</SectionTitle>
          <CommentEditor
            key={round}
            initial={null}
            people={people}
            label={t('comments.add')}
            submitLabel={t('comments.submit')}
            pending={mutations.add.isPending}
            error={mutations.add.isError ? mutations.add.error : null}
            onSubmit={(body: Document): void =>
              mutations.add.mutate(body, { onSuccess: (): void => setRound(round + 1) })
            }
          />
        </Box>
      )}
    </Box>
  )
}
