// -- Imports bibliothèques --
import type { MouseEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/projects/board/Board.module.css'
import { CardBody } from '@/pages/projects/board/CardBody'
import type { IssueCardProps } from '@/pages/projects/board/board.types'
import { useRestoreFocus } from '@/pages/projects/planning/useRestoreFocus'
import { ticketPath } from '@/router/constants'

/**
 * Carte déplaçable. Le contenu est un composant mémorisé à part : à chaque mouvement de la souris le crochet de
 * glisser redessine cette enveloppe, pas la carte. Clavier : la poignée prend la carte, le bouton « Déplacer »
 * ouvre la liste des colonnes permises.
 */
export const IssueCard = ({
  issue,
  projectId,
  pending,
  blocked,
  drop,
  onMove,
}: IssueCardProps): ReactElement => {
  const { t } = useTranslation('planning')
  const navigate: NavigateFunction = useNavigate()
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: issue.id,
    data: { type: 'card', issue },
    disabled: { droppable: blocked },
  })

  // Un clic sur le corps de la carte ouvre le ticket ; les boutons et les liens font leur propre travail.
  useRestoreFocus(issue.id)

  const open = (event: MouseEvent<HTMLLIElement>): void => {
    if ((event.target as HTMLElement).closest('a, button') === null) {
      void navigate(ticketPath(projectId, issue.number))
    }
  }

  return (
    // La carte entière s'ouvre à la souris ; au clavier, le titre est un lien.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <li
      ref={setNodeRef}
      id={`card-${issue.id}`}
      className={classes['card']}
      data-dragging={isDragging}
      data-pending={pending}
      data-drop={drop ?? undefined}
      aria-busy={pending}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...listeners}
      onClick={open}
    >
      <button
        type="button"
        id={`handle-${issue.id}`}
        ref={setActivatorNodeRef}
        className={`${classes['iconButton']} ${classes['handle']}`}
        {...attributes}
        aria-label={t('board.card.grab', { key: issue.key })}
      >
        <Icon name="grip" />
      </button>
      <CardBody
        issue={issue}
        projectId={projectId}
        pending={pending}
        onMove={onMove}
      />
    </li>
  )
}
