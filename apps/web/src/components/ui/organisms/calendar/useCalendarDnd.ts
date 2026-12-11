// -- Imports bibliothèques --
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  MouseSensor,
  useSensor,
  useSensors,
  type Active,
  type Announcements,
  type DragCancelEvent,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type Over,
  type SensorDescriptor,
  type SensorOptions,
} from '@dnd-kit/core'

// -- Imports internes --
import type { CalendarItem } from '@/components/ui/organisms/types/calendar.types'
import { formatFullDate } from '@/utils/calendarDate.utils'

const itemOf = (active: Active | null): CalendarItem | null =>
  (active?.data.current?.['item'] as CalendarItem | undefined) ?? null

const dateOf = (over: Over | null): string | null =>
  (over?.data.current?.['date'] as string | null | undefined) ?? null

/** Ce que le calendrier tient du glisser-déposer : capteurs, élément tenu, gestionnaires et annonces en français. */
export type CalendarDnd = {
  sensors: SensorDescriptor<SensorOptions>[]
  held: CalendarItem | null
  onDragStart: (event: DragStartEvent) => void
  onDragEnd: (event: DragEndEvent) => void
  onDragCancel: () => void
  announcements: Announcements
  instructions: string
}

/**
 * Glisser un élément sur un jour, à la souris seulement : au doigt et au clavier, le bouton « Changer l'échéance »
 * fait le même geste sans précision de pointage. Déposé sur son propre jour, sur la liste sans date ou hors de la
 * grille, il ne bouge pas.
 */
export const useCalendarDnd = (
  onMove: ((item: CalendarItem, date: string) => void) | undefined,
): CalendarDnd => {
  const { t } = useTranslation()
  const [held, setHeld] = useState<CalendarItem | null>(null)
  const sensors: SensorDescriptor<SensorOptions>[] = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
  )
  const label = (active: Active): string => itemOf(active)?.label ?? ''

  return {
    sensors,
    held,
    onDragStart: ({ active }: DragStartEvent): void => setHeld(itemOf(active)),
    onDragEnd: ({ active, over }: DragEndEvent): void => {
      setHeld(null)
      const item: CalendarItem | null = itemOf(active)
      const date: string | null = dateOf(over)
      if (item !== null && date !== null && date !== item.date && onMove !== undefined) {
        onMove(item, date)
      }
    },
    onDragCancel: (): void => setHeld(null),
    announcements: {
      onDragStart: ({ active }: DragStartEvent): string =>
        t('calendar.drag.start', { label: label(active) }),
      onDragOver: ({ active, over }: DragOverEvent): string | undefined => {
        const date: string | null = dateOf(over)

        return date === null
          ? t('calendar.drag.nowhere', { label: label(active) })
          : t('calendar.drag.over', { label: label(active), date: formatFullDate(date) })
      },
      onDragEnd: ({ active, over }: DragEndEvent): string => {
        const date: string | null = dateOf(over)

        return date === null
          ? t('calendar.drag.cancelled', { label: label(active) })
          : t('calendar.drag.dropped', { label: label(active), date: formatFullDate(date) })
      },
      onDragCancel: ({ active }: DragCancelEvent): string =>
        t('calendar.drag.cancelled', { label: label(active) }),
    },
    instructions: t('calendar.drag.instructions'),
  }
}
