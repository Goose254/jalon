// -- Imports bibliothèques --
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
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

// -- Imports internes --
import type {
  DropPosition,
  TreeDragState,
  UseTreeDnd,
  UseTreeDndOptions,
} from '@/pages/spaces/tree/tree.types'
import { isInside, moveOfDrop, positionOf } from '@/pages/spaces/tree/tree.utils'
import type { PageNode } from '@/types/spaces/spaces.types'

const IDLE: TreeDragState = { activeId: null, overId: null, refusedId: null, position: 'inside' }

/** Ordonnée du pointeur au moment du glisser : celle du geste de départ, décalée du déplacement. */
const pointerY = (event: DragMoveEvent | DragEndEvent): number | null => {
  const origin: Event = event.activatorEvent
  const start: number | null =
    'clientY' in origin
      ? Number(origin.clientY)
      : 'touches' in origin
        ? Number((origin.touches as TouchList)[0]?.clientY ?? Number.NaN)
        : null

  return start === null || Number.isNaN(start) ? null : start + event.delta.y
}

/**
 * Glisser-déposer de l'arbre des pages : une ligne tenue se dépose avant, après ou dans une autre, selon la
 * zone sous le pointeur. Les cibles se lisent dans la géométrie vivante au moment du dépôt. Souris et toucher
 * seulement : le clavier passe par « Déplacer », « Monter » et « Descendre ».
 */
export const useTreeDnd = ({ canMove, data, onMove }: UseTreeDndOptions): UseTreeDnd => {
  const { t } = useTranslation('spaces')
  const [drag, setDrag] = useState<TreeDragState>(IDLE)
  const [held, setHeld] = useState<PageNode | null>(null)
  const sensors: SensorDescriptor<SensorOptions>[] = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  )

  /** Vrai quand déposer sur `over` est permis : on ne dépose pas une page sur elle-même ni dans ses descendantes. */
  const allowed = (activeId: string, over: Over | null): boolean =>
    over !== null &&
    String(over.id) !== activeId &&
    (data.mode === 'lazy' || !isInside(data.byId, String(over.id), activeId))

  const positionAt = (event: DragMoveEvent | DragEndEvent): DropPosition => {
    const y: number | null = pointerY(event)

    return event.over === null || y === null
      ? 'inside'
      : positionOf(y, event.over.rect.top, event.over.rect.height)
  }

  const onDragStart = ({ active }: DragStartEvent): void => {
    if (!canMove) {
      return
    }
    const node: PageNode | undefined = data.byId.get(String(active.id))
    setHeld(node ?? null)
    setDrag({ ...IDLE, activeId: String(active.id) })
  }

  const onDragMove = (event: DragMoveEvent): void => {
    const activeId: string = String(event.active.id)
    const overId: string | null = allowed(activeId, event.over) ? String(event.over?.id) : null
    // Survoler une ligne où le dépôt est refusé se voit : la page n'entre pas sous elle-même.
    const refusedId: string | null =
      overId === null && event.over !== null && String(event.over.id) !== activeId
        ? String(event.over.id)
        : null
    const position: DropPosition = positionAt(event)
    setDrag((state: TreeDragState): TreeDragState =>
      state.overId === overId && state.refusedId === refusedId && state.position === position
        ? state
        : { activeId, overId, refusedId, position },
    )
  }

  const reset = (): void => {
    setDrag(IDLE)
    setHeld(null)
  }

  const onDragEnd = (event: DragEndEvent): void => {
    const activeId: string = String(event.active.id)
    const position: DropPosition = positionAt(event)
    reset()
    const target: PageNode | undefined =
      event.over === null ? undefined : data.byId.get(String(event.over.id))
    if (!canMove || target === undefined || !allowed(activeId, event.over)) {
      return
    }
    onMove(moveOfDrop(activeId, target, position))
  }

  const title = (id: unknown): string => data.byId.get(String(id))?.title ?? ''

  const announcements: Announcements = {
    onDragStart: ({ active }: DragStartEvent): string =>
      t('tree.dnd.start', { title: title(active.id) }),
    onDragOver: ({ active, over }: DragOverEvent): string | undefined =>
      over === null
        ? undefined
        : allowed(String(active.id), over)
          ? t('tree.dnd.over', { title: title(active.id), target: title(over.id) })
          : t('tree.dnd.refused', { title: title(active.id), target: title(over.id) }),
    onDragEnd: ({ active, over }: DragEndEvent): string =>
      over === null
        ? t('tree.dnd.dropped', { title: title(active.id) })
        : t('tree.dnd.moved', { title: title(active.id), target: title(over.id) }),
    onDragCancel: ({ active }: DragCancelEvent): string =>
      t('tree.dnd.cancel', { title: title(active.id) }),
  }

  return {
    drag,
    held,
    sensors,
    announcements,
    onDragStart,
    onDragMove,
    onDragEnd,
    onDragCancel: reset,
  }
}
