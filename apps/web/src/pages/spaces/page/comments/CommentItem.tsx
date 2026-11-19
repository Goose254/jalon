// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { Document } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { RichTextView } from '@/components/ui/organisms/editor/RichTextView'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { PersonLabel } from '@/pages/projects/tickets/shared/PersonLabel'
import classes from '@/pages/spaces/page/Page.module.css'
import { CommentEditor } from '@/pages/spaces/page/comments/CommentEditor'
import type { CommentItemProps } from '@/pages/spaces/page/comments/comments.types'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState } from '@/types/auth/auth.types'
import { formatRelative } from '@/utils/date.utils'

/**
 * Un commentaire : auteur, date, texte rendu ; modifier (le sien), supprimer (le sien, ou avec la modération),
 * résoudre ou rouvrir (pour qui peut commenter). Un commentaire résolu le dit et par qui.
 */
export const CommentItem = ({
  comment,
  access,
  people,
  mutations,
  onFailure,
}: CommentItemProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const userId: string = useAuthStore((state: AuthState): string => state.user?.id ?? '')
  const [editing, setEditing] = useState<boolean>(false)
  const [confirming, setConfirming] = useState<boolean>(false)
  const own: boolean = comment.author?.id === userId
  const { edit, remove, resolve } = mutations

  return (
    <article
      className={classes['comment']}
      data-resolved={comment.resolved ? '' : undefined}
    >
      <Box className={classes['commentHead']}>
        <PersonLabel
          person={comment.author}
          emptyText={t('comments.unknownAuthor')}
        />
        <span className={classes['faint']}>
          {formatRelative(comment.createdAt)}
          {comment.editedAt !== null && ` (${t('comments.edited')})`}
        </span>
        {comment.resolved && (
          <StatusBadge tone="ok">
            {comment.resolvedBy === null
              ? t('comments.resolved')
              : t('comments.resolvedBy', { name: comment.resolvedBy.displayName })}
          </StatusBadge>
        )}
        <Box className={classes['grow']} />
        {!editing && access.comment && (
          <SecondaryButton
            size="sm"
            loading={resolve.isPending && resolve.variables?.commentId === comment.id}
            onClick={(): void => {
              onFailure(null)
              resolve.mutate(
                { commentId: comment.id, resolved: !comment.resolved },
                { onError: onFailure },
              )
            }}
          >
            {comment.resolved ? t('comments.reopen') : t('comments.resolve')}
          </SecondaryButton>
        )}
        {!editing && own && access.comment && (
          <SecondaryButton
            size="sm"
            onClick={(): void => {
              edit.reset()
              setEditing(true)
            }}
          >
            {t('comments.edit')}
          </SecondaryButton>
        )}
        {!editing && (own || access.moderate) && (
          <DefaultButton
            size="sm"
            onClick={(): void => {
              onFailure(null)
              setConfirming(true)
            }}
          >
            {t('comments.delete')}
          </DefaultButton>
        )}
      </Box>
      {editing ? (
        <CommentEditor
          initial={comment.body}
          people={people}
          label={t('comments.edit')}
          submitLabel={t('comments.save')}
          pending={edit.isPending}
          error={edit.isError ? edit.error : null}
          autoFocus
          onCancel={(): void => setEditing(false)}
          onSubmit={(body: Document): void =>
            edit.mutate(
              { commentId: comment.id, body },
              { onSuccess: (): void => setEditing(false) },
            )
          }
        />
      ) : (
        <RichTextView
          document={comment.body}
          members={people}
        />
      )}
      <ConfirmDialog
        opened={confirming}
        tone="danger"
        title={t('comments.deleteTitle')}
        confirmLabel={t('comments.delete')}
        loading={remove.isPending}
        onCancel={(): void => setConfirming(false)}
        onConfirm={(): void =>
          remove.mutate(comment.id, {
            onSuccess: (): void => setConfirming(false),
            onError: (error: Error): void => {
              setConfirming(false)
              onFailure(error)
            },
          })
        }
      >
        <p>{t('comments.deleteText')}</p>
      </ConfirmDialog>
    </article>
  )
}
