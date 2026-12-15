// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { GuestCommentView } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useGuestComments } from '@/hooks/guests/useGuestSpaceQueries'
import classes from '@/pages/guest/Guest.module.css'
import { GuestCommentForm } from '@/pages/guest/GuestCommentForm'
import { GuestCommentItem } from '@/pages/guest/GuestCommentItem'
import { GuestMissing } from '@/pages/guest/GuestMissing'
import type { GuestCommentsProps } from '@/pages/guest/types'

/**
 * Commentaires que l'invité peut lire : les siens, ceux des autres invités et ceux que l'équipe a rendus visibles. Le
 * champ n'apparaît qu'avec un partage qui permet de commenter.
 */
export const GuestComments = ({ ticket }: GuestCommentsProps): ReactElement => {
  const { t } = useTranslation('guests')
  const comments = useGuestComments(ticket.shareId)

  return (
    <Card
      title={t('space.comments.title')}
      headingLevel={2}
    >
      <CardBody>
        <Box className={classes['stack']}>
          {comments.isPending && <LoadingState variant="section" />}
          {comments.isError && (
            <GuestMissing
              missing={false}
              onRetry={(): void => void comments.refetch()}
            />
          )}
          {comments.data?.length === 0 && (
            <p className={classes['muted']}>{t('space.comments.empty')}</p>
          )}
          {comments.data !== undefined && comments.data.length > 0 && (
            <ul className={classes['comments']}>
              {comments.data.map((comment: GuestCommentView): ReactElement => (
                <GuestCommentItem
                  key={comment.id}
                  comment={comment}
                />
              ))}
            </ul>
          )}
          {ticket.level === 'comment' ? (
            <GuestCommentForm shareId={ticket.shareId} />
          ) : (
            <p className={classes['muted']}>{t('space.comments.readOnly')}</p>
          )}
        </Box>
      </CardBody>
    </Card>
  )
}
