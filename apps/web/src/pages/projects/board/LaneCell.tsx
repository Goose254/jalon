// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/projects/board/Board.module.css'
import { IssueCard } from '@/pages/projects/board/IssueCard'
import type { LaneCellProps } from '@/pages/projects/board/board.types'
import { cellId } from '@/pages/projects/board/board.utils'
import type { PlanningIssue } from '@/types/planning/planning.types'

/**
 * Les cartes d'une colonne dans une ligne : zone de dépôt et liste triable. Pendant un glisser, une colonne que
 * la carte tenue ne peut pas atteindre est grisée et ne reçoit rien ; la colonne d'origine ne reçoit un
 * classement qu'avec le droit de classer.
 */
export const LaneCell = ({
  projectId,
  laneKey,
  laneLabel,
  column,
  issues,
  landmark,
  pendingId,
  drag,
  onMove,
}: LaneCellProps): ReactElement => {
  const { t } = useTranslation('planning')
  const statusId: string = column.status.id
  const dragging: boolean = drag.activeId !== null
  const origin: boolean = statusId === drag.fromStatusId
  const blocked: boolean =
    dragging && (origin ? !drag.canReorder : drag.allowed !== null && !drag.allowed.has(statusId))
  const { setNodeRef } = useDroppable({
    id: cellId(laneKey, statusId),
    data: { type: 'cell' },
    disabled: blocked,
  })

  return (
    <Box
      ref={setNodeRef}
      component={landmark ? 'section' : 'div'}
      role={landmark ? undefined : 'group'}
      aria-labelledby={landmark ? `column-${statusId}` : undefined}
      aria-label={landmark ? undefined : `${column.status.name}, ${laneLabel}`}
      className={classes['cell']}
      data-droppable={dragging && !blocked}
      data-over={dragging && !blocked && drag.overStatus === statusId}
      data-blocked={blocked}
    >
      <SortableContext
        items={issues.map((issue: PlanningIssue): string => issue.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul className={classes['list']}>
          {issues.map((issue: PlanningIssue): ReactElement => (
            <IssueCard
              key={issue.id}
              issue={issue}
              projectId={projectId}
              pending={pendingId === issue.id}
              blocked={blocked}
              drop={dragging && !origin && drag.overCard === issue.id ? drag.overSide : null}
              onMove={onMove}
            />
          ))}
        </ul>
      </SortableContext>
      {blocked && <span className={classes['blockedNote']}>{t('board.cell.blocked')}</span>}
      {!blocked && issues.length === 0 && (
        <span className={classes['cellEmpty']}>{t('board.cell.empty')}</span>
      )}
    </Box>
  )
}
