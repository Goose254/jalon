// -- Imports bibliothèques --
import { useCallback, useMemo, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { DndContext, DragOverlay } from '@dnd-kit/core'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useEpicsQuery } from '@/hooks/issues/useEpicsQuery'
import { useWorkflowQuery } from '@/hooks/issues/useProjectDefinitions'
import { useProjectPeople } from '@/hooks/issues/useProjectPeople'
import { useBoardFilters } from '@/hooks/planning/useBoardFilters'
import { useBoardQuery } from '@/hooks/planning/usePlanningQueries'
import classes from '@/pages/projects/board/Board.module.css'
import { BoardGrid } from '@/pages/projects/board/BoardGrid'
import { BoardToolbar } from '@/pages/projects/board/BoardToolbar'
import { CardBody } from '@/pages/projects/board/CardBody'
import { MoveDialog } from '@/pages/projects/board/MoveDialog'
import { SprintBanner } from '@/pages/projects/board/SprintBanner'
import type { BoardLane, LaneLabels } from '@/pages/projects/board/board.types'
import { buildLanes } from '@/pages/projects/board/board.utils'
import { useBoardActions } from '@/pages/projects/board/useBoardActions'
import { useBoardDnd } from '@/pages/projects/board/useBoardDnd'
import { useSubtaskCards } from '@/pages/projects/board/useSubtaskCards'
import { dropCollision } from '@/pages/projects/planning/dropCollision'
import { ProjectNotFound } from '@/pages/projects/project/ProjectNotFound'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { SubtasksRefusalDialog } from '@/pages/projects/tickets/shared/SubtasksRefusalDialog'
import { statusOf } from '@/services/api/error.utils'
import type { Board, BoardColumn } from '@/types/planning/board.types'
import type { PlanningIssue } from '@/types/planning/planning.types'

/**
 * Onglet du tableau : colonnes par statut, cartes déplaçables à la souris, au toucher et au clavier, filtres
 * dans l'adresse et regroupement en lignes. Le serveur décide de chaque déplacement ; un refus remet la carte.
 */
export const ProjectBoardTab = (): ReactElement => {
  const { t } = useTranslation('planning')
  const { project } = useProjectContext()
  const filters = useBoardFilters()
  const subtaskCards = useSubtaskCards()
  const query = useBoardQuery(
    project.id,
    subtaskCards.on ? { ...filters.filters, subtasks: true } : filters.filters,
  )
  const workflow = useWorkflowQuery(project.id)
  const { people } = useProjectPeople(project.id)
  const epics = useEpicsQuery(project.id, workflow.data?.types ?? [])
  const [moving, setMoving] = useState<PlanningIssue | null>(null)
  const board: Board | undefined = query.data
  const columns: readonly BoardColumn[] = useMemo(
    (): readonly BoardColumn[] => board?.columns ?? [],
    [board],
  )
  const canReorder: boolean = project.permissions.includes('issue.edit.any')
  const canManage: boolean = project.permissions.includes('sprint.manage')
  const actions = useBoardActions(project.id, columns)
  const dnd = useBoardDnd({
    projectId: project.id,
    columns,
    canReorder,
    onDrop: actions.move,
  })
  const labels = useMemo(
    (): LaneLabels => ({ noEpic: t('board.lane.noEpic'), unassigned: t('board.lane.unassigned') }),
    [t],
  )
  const lanes: BoardLane[] = useMemo(
    (): BoardLane[] => buildLanes(columns, filters.lanes, labels),
    [columns, filters.lanes, labels],
  )
  const openMove = useCallback((issue: PlanningIssue): void => setMoving(issue), [])

  if (query.isError && statusOf(query.error) === 404) {
    return <ProjectNotFound />
  }
  if (query.isError && board === undefined) {
    return (
      <ProjectFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }
  if (board === undefined) {
    return <LoadingState variant="page" />
  }

  return (
    <Box className={classes['board']}>
      <SprintBanner
        board={board}
        projectId={project.id}
        canManage={canManage}
      />
      <BoardToolbar
        state={filters}
        types={workflow.data?.types ?? []}
        people={people}
        epics={epics.data ?? []}
      />
      <CheckField
        label={t('board.subtasks.cards')}
        checked={subtaskCards.on}
        onChange={subtaskCards.set}
      />
      {actions.confirm !== null && (
        <SubtasksRefusalDialog
          refusal={actions.confirm.refusal}
          loading={false}
          onCancel={actions.dismissConfirm}
          onConfirm={(): void => {
            const pending = actions.confirm
            actions.dismissConfirm()
            if (pending !== null) {
              actions.move({ ...pending.variables, confirmSubtasks: true }, true)
            }
          }}
        />
      )}
      <Box>
        {(actions.notice !== null || actions.warning !== null) && (
          <Box className={classes['notice']}>
            <Box className={classes['noticeText']}>
              <InlineAlert tone={actions.notice !== null ? 'danger' : 'warn'}>
                {actions.notice ?? actions.warning}
              </InlineAlert>
            </Box>
            <DefaultButton
              size="sm"
              onClick={actions.dismiss}
            >
              {t('board.refused.dismiss')}
            </DefaultButton>
          </Box>
        )}
      </Box>
      <DndContext
        sensors={dnd.sensors}
        collisionDetection={dropCollision}
        accessibility={{
          announcements: dnd.announcements,
          screenReaderInstructions: { draggable: dnd.instructions },
        }}
        {...dnd.handlers}
      >
        <BoardGrid
          projectId={project.id}
          columns={columns}
          lanes={lanes}
          mode={filters.lanes}
          pendingId={actions.pendingId}
          drag={dnd.drag}
          onMove={openMove}
          done={{
            windowDays: board.doneWindowDays,
            doneBefore: board.doneBefore,
            canArchive:
              project.permissions.includes('issue.archive') &&
              project.permissions.includes('issue.edit.any') &&
              project.archivedAt === null,
          }}
        />
        <DragOverlay dropAnimation={null}>
          {dnd.held === null ? null : (
            <Box className={`${classes['card']} ${classes['overlay']}`}>
              <CardBody
                issue={dnd.held}
                projectId={project.id}
                pending={false}
              />
            </Box>
          )}
        </DragOverlay>
      </DndContext>
      <MoveDialog
        projectId={project.id}
        issue={moving}
        columns={columns}
        onClose={(): void => setMoving(null)}
        onChoose={(issue: PlanningIssue, statusId: string): void => {
          const column: BoardColumn | undefined = columns.find(
            (candidate: BoardColumn): boolean => candidate.status.id === statusId,
          )
          setMoving(null)
          actions.move(
            {
              issue,
              statusId,
              index: column?.issues.length ?? 0,
              placement: { at: 'bottom' },
            },
            true,
          )
        }}
      />
    </Box>
  )
}
