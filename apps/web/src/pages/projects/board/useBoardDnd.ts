// -- Imports bibliothèques --
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Active,
  type Announcements,
  type DragCancelEvent,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  type DragStartEvent,
  type Over,
  type SensorDescriptor,
  type SensorOptions,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'

// -- Imports internes --
import type { BoardMoveVariables } from '@/hooks/planning/types'
import { useTargetStatuses } from '@/hooks/planning/usePlanningQueries'
import type {
  BoardDragState,
  UseBoardDndOptions,
  UseBoardDnd,
} from '@/pages/projects/board/board.types'
import { statusOfCell } from '@/pages/projects/board/board.utils'
import type { BoardColumn } from '@/types/planning/board.types'
import type { PlanningIssue } from '@/types/planning/planning.types'
import { dropPlacement } from '@/utils/planningCache.utils'

const IDLE: BoardDragState = {
  activeId: null,
  fromStatusId: null,
  allowed: null,
  canReorder: false,
  overStatus: null,
  overCard: null,
  overSide: 'before',
}

const issueOf = (active: Active | Over | null): PlanningIssue | null =>
  (active?.data.current?.['issue'] as PlanningIssue | undefined) ?? null

/** Statut visé par une cible : la colonne d'une carte survolée, ou celle d'une cellule. */
const statusOfTarget = (over: Over): string | null =>
  over.data.current?.['type'] === 'card'
    ? (issueOf(over)?.status.id ?? null)
    : statusOfCell(String(over.id))

/** Vrai quand le centre de la carte tenue est sous celui de la cible. */
const isAfter = (active: Active, over: Over): boolean => {
  const held = active.rect.current.translated

  return held !== null && held.top + held.height / 2 > over.rect.top + over.rect.height / 2
}

/**
 * Glisser-déposer du tableau : capteurs souris, toucher et clavier, lecture des statuts atteignables au début du
 * glisser, cible et place du dépôt, annonces en français. L'état du glisser vit ici, hors de la liste des cartes.
 */
export const useBoardDnd = ({
  projectId,
  columns,
  canReorder,
  onDrop,
}: UseBoardDndOptions): UseBoardDnd => {
  const { t } = useTranslation('planning')
  const loadTargets = useTargetStatuses(projectId)
  const [drag, setDrag] = useState<BoardDragState>(IDLE)
  const [held, setHeld] = useState<PlanningIssue | null>(null)
  const sensors: SensorDescriptor<SensorOptions>[] = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const byStatus: Map<string, BoardColumn> = useMemo(
    (): Map<string, BoardColumn> =>
      new Map(
        columns.map((column: BoardColumn): [string, BoardColumn] => [column.status.id, column]),
      ),
    [columns],
  )

  const reset = (): void => {
    setDrag(IDLE)
    setHeld(null)
  }

  const onDragStart = ({ active }: DragStartEvent): void => {
    const issue: PlanningIssue | null = issueOf(active)
    if (issue === null) {
      return
    }
    setHeld(issue)
    setDrag({ ...IDLE, activeId: issue.id, fromStatusId: issue.status.id, canReorder })
    const settle = (allowed: Set<string>): void =>
      setDrag((state: BoardDragState): BoardDragState =>
        state.activeId === issue.id ? { ...state, allowed } : state,
      )
    // Sans réponse du serveur, rien n'est grisé : il refusera le dépôt s'il y a lieu.
    loadTargets(issue).then(
      (ids: string[]): void => settle(new Set(ids)),
      (): void => settle(new Set(columns.map((column: BoardColumn): string => column.status.id))),
    )
  }

  const onDragMove = ({ active, over }: DragMoveEvent): void => {
    const status: string | null = over === null ? null : statusOfTarget(over)
    const card: string | null = over?.data.current?.['type'] === 'card' ? String(over.id) : null
    const side: 'before' | 'after' = over !== null && isAfter(active, over) ? 'after' : 'before'
    setDrag((state: BoardDragState): BoardDragState =>
      state.overStatus === status && state.overCard === card && state.overSide === side
        ? state
        : { ...state, overStatus: status, overCard: card, overSide: side },
    )
  }

  const onDragEnd = ({ active, over, activatorEvent }: DragEndEvent): void => {
    const issue: PlanningIssue | null = issueOf(active)
    const state: BoardDragState = drag
    const byKeyboard: boolean = activatorEvent instanceof KeyboardEvent
    reset()
    const statusId: string | null = over === null ? null : statusOfTarget(over)
    const column: BoardColumn | undefined = statusId === null ? undefined : byStatus.get(statusId)
    if (over === null || issue === null || statusId === null || column === undefined) {
      return
    }
    const same: boolean = statusId === issue.status.id
    if (same ? !canReorder : state.allowed !== null && !state.allowed.has(statusId)) {
      return
    }
    const ids: string[] = column.issues.map((card: PlanningIssue): string => card.id)
    const overCard: string | null = over.data.current?.['type'] === 'card' ? String(over.id) : null
    const { index, placement } = dropPlacement(ids, issue.id, overCard, isAfter(active, over))
    if (same && index === ids.indexOf(issue.id)) {
      return
    }
    const move: BoardMoveVariables = { issue, statusId, index, placement }
    onDrop(move, byKeyboard)
  }

  const onDragCancel = (_event: DragCancelEvent): void => reset()

  const nameOf = (over: Over | null): string => {
    if (over === null) {
      return ''
    }
    const issue: PlanningIssue | null =
      over.data.current?.['type'] === 'card' ? issueOf(over) : null
    const status: string | null = statusOfTarget(over)
    const column: BoardColumn | undefined = status === null ? undefined : byStatus.get(status)

    return issue === null
      ? t('board.drag.column', { name: column?.status.name ?? '' })
      : t('board.drag.card', { key: issue.key, name: column?.status.name ?? '' })
  }
  const keyOf = (active: Active): string => issueOf(active)?.key ?? ''

  const announcements: Announcements = {
    onDragStart: ({ active }: DragStartEvent): string =>
      t('board.drag.start', { key: keyOf(active) }),
    onDragOver: ({ active, over }: DragOverEvent): string | undefined =>
      over === null
        ? t('board.drag.nowhere', { key: keyOf(active) })
        : over.id === active.id
          ? t('board.drag.origin', { key: keyOf(active) })
          : t('board.drag.over', { key: keyOf(active), target: nameOf(over) }),
    onDragEnd: ({ active, over }: DragEndEvent): string =>
      over === null
        ? t('board.drag.cancelled', { key: keyOf(active) })
        : t('board.drag.dropped', { key: keyOf(active), target: nameOf(over) }),
    onDragCancel: ({ active }: DragCancelEvent): string =>
      t('board.drag.cancelled', { key: keyOf(active) }),
  }

  return {
    sensors,
    drag,
    held,
    announcements,
    instructions: t('board.drag.instructions'),
    handlers: { onDragStart, onDragMove, onDragEnd, onDragCancel },
  }
}
