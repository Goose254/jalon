// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { useCommentGuestVisibility, useGuestShares } from '@/hooks/guests/useGuestShares'
import type { CommentGuestToggleProps } from '@/pages/projects/tickets/view/view.types'

/**
 * Montre un commentaire de l'équipe aux invités du ticket, ou le rend de nouveau interne : seulement pour qui gère les
 * invités, et pour montrer, seulement sur un ticket partagé. Le serveur garde la trace du changement ; un échec est dit
 * par le commentaire, sous son en-tête.
 */
export const CommentGuestToggle = ({
  comment,
  context,
  onFailure,
}: CommentGuestToggleProps): ReactElement | null => {
  const { t } = useTranslation('guests')
  const { project, issue } = context
  const shares = useGuestShares({ kind: 'ticket', projectId: project.id, number: issue.number })
  const visibility = useCommentGuestVisibility(project.id, issue.number)
  const canManage: boolean = shares.data?.canManage === true
  const shared: boolean = (shares.data?.liveCount ?? 0) > 0

  if (!canManage || (!comment.guestVisible && !shared)) {
    return null
  }

  return (
    <DefaultButton
      size="sm"
      loading={visibility.isPending}
      onClick={(): void =>
        visibility.mutate(
          { commentId: comment.id, visible: !comment.guestVisible },
          {
            onSuccess: (): void => onFailure(false),
            onError: (): void => onFailure(true),
          },
        )
      }
    >
      {comment.guestVisible ? t('comments.hide') : t('comments.show')}
    </DefaultButton>
  )
}
