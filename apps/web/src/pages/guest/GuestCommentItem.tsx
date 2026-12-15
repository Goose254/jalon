// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { Document } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { RichTextView } from '@/components/ui/organisms/editor/RichTextView'
import classes from '@/pages/guest/Guest.module.css'
import { guestDocument } from '@/pages/guest/guest.utils'
import type { GuestCommentItemProps } from '@/pages/guest/types'
import { formatRelative } from '@/utils/date.utils'

/** Un commentaire vu par l'invité : le nom de l'auteur, « Équipe » ou « Invité », la date et le texte. */
export const GuestCommentItem = ({ comment }: GuestCommentItemProps): ReactElement => {
  const { t } = useTranslation('guests')
  const body: Document | null = guestDocument(comment.body)
  const author: string = comment.own
    ? t('space.comments.you')
    : (comment.authorName ?? t('space.comments.removed'))

  return (
    <li className={classes['comment']}>
      <Box className={classes['commentHead']}>
        <span className={classes['author']}>{author}</span>
        <StatusBadge tone={comment.from === 'team' ? 'info' : 'outline'}>
          {comment.from === 'team' ? t('space.comments.team') : t('space.comments.guest')}
        </StatusBadge>
        <time
          dateTime={comment.createdAt}
          className={classes['date']}
        >
          {formatRelative(comment.createdAt)}
        </time>
      </Box>
      {body !== null && <RichTextView document={body} />}
    </li>
  )
}
