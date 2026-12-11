// -- Imports bibliothèques --
import { createContext, useContext } from 'react'

// -- Imports internes --
import type { CalendarContextValue } from '@/components/ui/organisms/types/calendar.types'

/** Ce que les cellules et les éléments du calendrier lisent, sans le passer de main en main. */
export const CalendarContext = createContext<CalendarContextValue>({
  today: '',
  view: 'month',
  showPeriods: false,
  draggable: false,
  countLabel: (count: number): string => String(count),
  moveLabel: '',
})

export const useCalendarContext = (): CalendarContextValue => useContext(CalendarContext)
