// -- Imports bibliothèques --
import type { CSSProperties, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/projects/board/Board.module.css'
import { BoardLaneView } from '@/pages/projects/board/BoardLaneView'
import { ColumnHeader } from '@/pages/projects/board/ColumnHeader'
import type { BoardGridProps, BoardLane } from '@/pages/projects/board/board.types'
import type { BoardColumn } from '@/types/planning/board.types'

/** Les colonnes du tableau : une rangée d'en-têtes, puis une ou plusieurs lignes de cellules sur la même grille. */
export const BoardGrid = ({
  projectId,
  columns,
  lanes,
  mode,
  pendingId,
  drag,
  onMove,
  done,
}: BoardGridProps): ReactElement => {
  const { t } = useTranslation('planning')
  const style: CSSProperties = { '--board-cols': columns.length } as CSSProperties

  return (
    <Box
      className={classes['scroller']}
      role="region"
      aria-label={t('board.columnsLabel')}
      tabIndex={0}
    >
      <Box
        className={classes['table']}
        style={style}
      >
        <Box className={classes['grid']}>
          {columns.map((column: BoardColumn): ReactElement => (
            <ColumnHeader
              key={column.status.id}
              projectId={projectId}
              column={column}
              done={done}
            />
          ))}
        </Box>
        {lanes.map((lane: BoardLane): ReactElement => (
          <BoardLaneView
            key={lane.key}
            projectId={projectId}
            columns={columns}
            lane={lane}
            grouped={mode !== 'none'}
            pendingId={pendingId}
            drag={drag}
            onMove={onMove}
          />
        ))}
      </Box>
    </Box>
  )
}
