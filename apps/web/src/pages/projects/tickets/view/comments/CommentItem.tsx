// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { Document } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { RichTextView } from '@/components/ui/organisms/editor/RichTextView'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { PersonLabel } from '@/pages/projects/tickets/shared/PersonLabel'
import { DocumentEditor } from '@/pages/projects/tickets/view/DocumentEditor'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { CommentItemProps } from '@/pages/projects/tickets/view/view.types'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState } from '@/types/auth/auth.types'
import { formatRelative } from '@/utils/date.utils'

/** Un commentaire : auteur, date, texte rendu ; modifier (le sien) et supprimer (le sien, ou avec la modération). */
export const CommentItem = ({
  comment,
  context,
  mutations,
  onRemoveError,
}: CommentItemProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const userId: string = useAuthStore((state: AuthState): string => state.user?.id ?? '')
  const { project, access, people } = context
  const [editing, setEditing] = useState<boolean>(false)
  const [confirming, setConfirming] = useState<boolean>(false)
  const own: boolean = comment.author?.id === userId
  const { editComment, removeComment } = mutations

  return (
    <article className={classes['comment']}>
      <Box className={classes['commentHead']}>
        <PersonLabel
          person={comment.author}
          emptyText={
            comment.origin === undefined
              ? t('comments.unknownAuthor')
              : t('comments.ruleAuthor', { name: comment.origin.rule.name })
          }
        />
        <span className={classes['commentDate']}>
          {formatRelative(comment.createdAt)}
          {comment.editedAt !== null && ` (${t('comments.edited')})`}
        </span>
        <Box className={classes['grow']} />
        {!editing && own && access.comment && (
          <SecondaryButton
            size="sm"
            onClick={(): void => {
              editComment.reset()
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
              onRemoveError(null)
              setConfirming(true)
            }}
          >
            {t('comments.delete')}
          </DefaultButton>
        )}
      </Box>
      {editing ? (
        <DocumentEditor
          initial={comment.body}
          members={people}
          projectId={project.id}
          label={t('comments.edit')}
          placeholder={t('comments.placeholder')}
          submitLabel={t('view.save')}
          pending={editComment.isPending}
          error={editComment.isError ? editComment.error : null}
          allowEmpty={false}
          autoFocus
          onCancel={(): void => setEditing(false)}
          onSubmit={(document: Document | null): void => {
            if (document !== null) {
              editComment.mutate(
                { commentId: comment.id, body: document },
                { onSuccess: (): void => setEditing(false) },
              )
            }
          }}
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
        loading={removeComment.isPending}
        onCancel={(): void => setConfirming(false)}
        onConfirm={(): void =>
          removeComment.mutate(comment.id, {
            onSuccess: (): void => setConfirming(false),
            onError: (error: Error): void => {
              setConfirming(false)
              onRemoveError(error)
            },
          })
        }
      >
        <p>{t('comments.deleteText')}</p>
      </ConfirmDialog>
    </article>
  )
}
