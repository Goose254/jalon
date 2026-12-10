// -- Imports bibliothèques --
import {
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type SensorDescriptor,
  type SensorOptions,
} from '@dnd-kit/core'
import type { HomeLayout } from '@jalon/shared'

// -- Imports internes --
import { columnOfDrop } from '@/pages/home/layout/dropTargets.utils'
import { positionOf } from '@/pages/home/layout/homeLayout.utils'
import type { BlockPosition, HomeCustomise, HomeDnd } from '@/pages/home/layout/layout.types'

/** Le glisser-déposer se tait : la région annoncée de l'accueil dit la place du bloc une fois déposé. */
const SILENT: Announcements = {
  onDragStart: (): undefined => undefined,
  onDragOver: (): undefined => undefined,
  onDragEnd: (): undefined => undefined,
  onDragCancel: (): undefined => undefined,
}

/**
 * Glisser-déposer des blocs à la souris et au doigt, en plus des boutons : un bloc déposé sur un autre prend son
 * rang, déposé dans une colonne hors de ses blocs il va à sa fin.
 */
export const useHomeDnd = (layout: HomeLayout, customise: HomeCustomise): HomeDnd => {
  const sensors: SensorDescriptor<SensorOptions>[] = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  )

  const onDragEnd = ({ active, over }: DragEndEvent): void => {
    if (over === null || over.id === active.id) {
      return
    }
    const column: 0 | 1 | null = columnOfDrop(String(over.id))
    if (column !== null) {
      customise.place(String(active.id), column, layout.columns[column].length)

      return
    }
    const target: BlockPosition | null = positionOf(layout, String(over.id))
    if (target !== null) {
      customise.place(String(active.id), target.column, target.index)
    }
  }

  return { sensors, onDragEnd, announcements: SILENT }
}
