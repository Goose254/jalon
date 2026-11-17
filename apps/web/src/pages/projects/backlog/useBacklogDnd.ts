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
import type {
  BacklogDragState,
  UseBacklogDnd,
  UseBacklogDndOptions,
} from '@/pages/projects/backlog/backlog.types'
import { keyOfGroupDrop } from '@/pages/projects/backlog/backlog.utils'
import { requestFocus } from '@/pages/projects/planning/focusRequest'
import { groupKey } from '@/services/planning/backlog.service'
import type { BacklogGroup } from '@/types/planning/backlog.types'
import type { PlanningIssue } from '@/types/planning/planning.types'
import { dropPlacement } from '@/utils/planningCache.utils'

const IDLE: BacklogDragState = {
  activeId: null,
  fromGroup: null,
  overGroup: null,
  overRow: null,
  overSide: 'before',
}

const issueOf = (source: Active | Over | null): PlanningIssue | null =>
  (source?.data.current?.['issue'] as PlanningIssue | undefined) ?? null

/** Vrai quand le centre de la ligne tenue est sous celui de la cible. */
const isAfter = (active: Active, over: Over): boolean => {
  const held = active.rect.current.translated

  return held !== null && held.top + held.height / 2 > over.rect.top + over.rect.height / 2
}

/**
 * Glisser-déposer du backlog : classer dans un groupe, ou planifier en déposant dans un autre. Capteurs souris,
 * toucher et clavier, annonces en français ; l'état du glisser vit ici, hors de la liste des lignes.
 */
export const useBacklogDnd = ({
  groups,
  access,
  onRank,
  onPlan,
}: UseBacklogDndOptions): UseBacklogDnd => {
  const { t } = useTranslation('planning')
  const [drag, setDrag] = useState<BacklogDragState>(IDLE)
  const [held, setHeld] = useState<PlanningIssue | null>(null)
  const sensors: SensorDescriptor<SensorOptions>[] = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const groupOfIssue: Map<string, string> = useMemo((): Map<string, string> => {
    const map: Map<string, string> = new Map()
    groups.forEach((group: BacklogGroup): void =>
      group.issues.forEach((issue: PlanningIssue): void => void map.set(issue.id, groupKey(group))),
    )

    return map
  }, [groups])

  /** Clé du groupe qu'une cible désigne : celui d'une ligne survolée, ou la zone d'un groupe. */
  const keyOfTarget = (over: Over): string | null =>
    over.data.current?.['type'] === 'row'
      ? (groupOfIssue.get(String(over.id)) ?? null)
      : keyOfGroupDrop(String(over.id))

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
    setDrag({ ...IDLE, activeId: issue.id, fromGroup: groupOfIssue.get(issue.id) ?? null })
  }

  const onDragMove = ({ active, over }: DragMoveEvent): void => {
    const group: string | null = over === null ? null : keyOfTarget(over)
    const row: string | null = over?.data.current?.['type'] === 'row' ? String(over.id) : null
    const side: 'before' | 'after' = over !== null && isAfter(active, over) ? 'after' : 'before'
    setDrag((state: BacklogDragState): BacklogDragState =>
      state.overGroup === group && state.overRow === row && state.overSide === side
        ? state
        : { ...state, overGroup: group, overRow: row, overSide: side },
    )
  }

  const onDragEnd = ({ active, over, activatorEvent }: DragEndEvent): void => {
    const issue: PlanningIssue | null = issueOf(active)
    const from: string | null = drag.fromGroup
    reset()
    const to: string | null = over === null ? null : keyOfTarget(over)
    const target: BacklogGroup | undefined = groups.find(
      (group: BacklogGroup): boolean => groupKey(group) === to,
    )
    if (over === null || issue === null || from === null || target === undefined) {
      return
    }
    const same: boolean = to === from
    if (same ? !access.canRank : !access.canPlan) {
      return
    }
    if (activatorEvent instanceof KeyboardEvent) {
      requestFocus(issue.id)
    }
    const ids: string[] = target.issues.map((row: PlanningIssue): string => row.id)
    const overRow: string | null = over.data.current?.['type'] === 'row' ? String(over.id) : null
    const { index, placement } = dropPlacement(ids, issue.id, overRow, isAfter(active, over))
    if (same) {
      if (index !== ids.indexOf(issue.id)) {
        onRank({ issue, groupId: target.id, index, placement })
      }

      return
    }
    onPlan({
      issue,
      fromGroupId: from === 'backlog' ? null : from,
      toGroupId: target.id,
      index,
      placement: access.canRank ? placement : null,
    })
  }

  const nameOf = (over: Over | null): string => {
    const key: string | null = over === null ? null : keyOfTarget(over)
    const group: BacklogGroup | undefined = groups.find(
      (candidate: BacklogGroup): boolean => groupKey(candidate) === key,
    )

    return group?.sprint?.name ?? t('backlog.group.backlog')
  }
  const keyOf = (active: Active): string => issueOf(active)?.key ?? ''

  const announcements: Announcements = {
    onDragStart: ({ active }: DragStartEvent): string =>
      t('backlog.drag.start', { key: keyOf(active) }),
    onDragOver: ({ active, over }: DragOverEvent): string =>
      over === null
        ? t('backlog.drag.nowhere', { key: keyOf(active) })
        : over.id === active.id
          ? t('backlog.drag.origin', { key: keyOf(active) })
          : t('backlog.drag.over', { key: keyOf(active), target: nameOf(over) }),
    onDragEnd: ({ active, over }: DragEndEvent): string =>
      over === null
        ? t('backlog.drag.cancelled', { key: keyOf(active) })
        : t('backlog.drag.dropped', { key: keyOf(active), target: nameOf(over) }),
    onDragCancel: ({ active }: DragCancelEvent): string =>
      t('backlog.drag.cancelled', { key: keyOf(active) }),
  }

  return {
    sensors,
    drag,
    held,
    announcements,
    instructions: t('backlog.drag.instructions'),
    handlers: { onDragStart, onDragMove, onDragEnd, onDragCancel: reset },
  }
}
