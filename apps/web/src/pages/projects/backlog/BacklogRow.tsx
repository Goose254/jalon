// -- Imports bibliothèques --
import type { KeyboardEvent, PointerEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SelectCell } from '@/components/ui/molecules/tables/SelectCell'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import { RowActions } from '@/pages/projects/backlog/RowActions'
import { RowBody } from '@/pages/projects/backlog/RowBody'
import type { BacklogRowProps } from '@/pages/projects/backlog/backlog.types'
import { useRestoreFocus } from '@/pages/projects/planning/useRestoreFocus'

/**
 * Ligne déplaçable du backlog. L'enveloppe se redessine à chaque mouvement du glisser ; le contenu et les boutons
 * sont mémorisés à part. La poignée prend la ligne au clavier (Espace), les boutons la classent sans glisser.
 */
export const BacklogRow = ({
  issue,
  projectId,
  first,
  last,
  more,
  canRank,
  draggable,
  targets,
  pending,
  blocked,
  drop,
  selected,
  onSelect,
  onRank,
  onMoveTo,
}: BacklogRowProps): ReactElement => {
  const { t } = useTranslation('planning')
  const { t: tickets } = useTranslation('tickets')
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
    data: { type: 'row', issue },
    disabled: { draggable: !draggable, droppable: blocked },
  })

  useRestoreFocus(issue.id)

  return (
    <li
      ref={setNodeRef}
      id={`row-${issue.id}`}
      className={classes['row']}
      data-dragging={isDragging}
      data-pending={pending}
      data-drop={drop ?? undefined}
      aria-busy={pending}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...listeners}
    >
      <button
        type="button"
        id={`handle-${issue.id}`}
        ref={setActivatorNodeRef}
        className={`${classes['iconButton']} ${classes['handle']}`}
        {...attributes}
        disabled={!draggable}
        aria-label={t('backlog.row.grab', { key: issue.key })}
      >
        <Icon name="grip" />
      </button>
      {/* La case ne prend pas la ligne : ni le glisser à la souris, ni les touches du glisser-déposer. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <span
        className={classes['rowSelect']}
        onPointerDown={(event: PointerEvent<HTMLSpanElement>): void => event.stopPropagation()}
        onKeyDown={(event: KeyboardEvent<HTMLSpanElement>): void => event.stopPropagation()}
      >
        <SelectCell
          label={tickets('bulk.row', { key: issue.key })}
          checked={selected}
          onToggle={(range: boolean): void => onSelect(issue.id, range)}
        />
      </span>
      <RowBody
        issue={issue}
        projectId={projectId}
        pending={pending}
      />
      <RowActions
        issue={issue}
        first={first}
        last={last}
        more={more}
        canRank={canRank}
        targets={targets}
        onRank={onRank}
        onMoveTo={onMoveTo}
      />
    </li>
  )
}
