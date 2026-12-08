// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { EpicBadge } from '@/components/ui/atoms/feedback/EpicBadge'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/projects/board/Board.module.css'
import { LaneCell } from '@/pages/projects/board/LaneCell'
import type { BoardLaneViewProps } from '@/pages/projects/board/board.types'
import type { BoardColumn } from '@/types/planning/board.types'

/** Une ligne du tableau : ses cellules, une par colonne, sous un titre qui la replie quand il y a un regroupement. */
export const BoardLaneView = ({
  projectId,
  columns,
  lane,
  grouped,
  pendingId,
  drag,
  onMove,
}: BoardLaneViewProps): ReactElement => {
  const { t } = useTranslation('planning')
  const [open, setOpen] = useState<boolean>(true)
  const cellsId: string = `lane-${lane.key}`

  return (
    <Box
      className={classes['lane']}
      data-grouped={grouped}
    >
      {grouped && (
        <button
          type="button"
          className={classes['laneHead']}
          aria-expanded={open}
          aria-controls={cellsId}
          onClick={(): void => setOpen(!open)}
        >
          <span className={classes['laneChevron']}>
            <Icon name="chevD" />
          </span>
          {lane.epicColor === undefined ? (
            <span>{lane.label}</span>
          ) : (
            <span className={classes['laneEpic']}>
              <EpicBadge color={lane.epicColor}>{lane.label}</EpicBadge>
            </span>
          )}
          <span className={classes['laneCount']}>
            {t('board.lane.count', { count: lane.count })}
          </span>
        </button>
      )}
      {open && (
        <Box
          id={cellsId}
          className={classes['grid']}
        >
          {columns.map((column: BoardColumn): ReactElement => (
            <LaneCell
              key={column.status.id}
              projectId={projectId}
              laneKey={lane.key}
              laneLabel={lane.label}
              column={column}
              issues={lane.cards[column.status.id] ?? []}
              landmark={!grouped}
              pendingId={pendingId}
              drag={drag}
              onMove={onMove}
            />
          ))}
        </Box>
      )}
    </Box>
  )
}
