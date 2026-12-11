// -- Imports internes --
import type { ReportRange } from '@/types/overview/reports.types'
import { addDays, addMonths, startOfMonth, toDayNumber } from '@/utils/calendarDate.utils'

/** Périodes proposées par le rapport de temps ; `custom` laisse choisir les deux dates. */
export const TIME_PRESETS = ['thisWeek', 'lastWeek', 'thisMonth', 'lastMonth', 'custom'] as const

export type TimePreset = (typeof TIME_PRESETS)[number]

/** Lundi de la semaine du jour donné (le 1er janvier 1970 est un jeudi). */
export const mondayOf = (day: string): string => addDays(day, -((toDayNumber(day) + 3) % 7))

/** Période d'un préréglage, d'après aujourd'hui ; `custom` rend la semaine en cours, point de départ de la saisie. */
export const presetRange = (preset: TimePreset, today: string): ReportRange => {
  switch (preset) {
    case 'lastWeek': {
      const monday: string = addDays(mondayOf(today), -7)

      return { from: monday, to: addDays(monday, 6) }
    }
    case 'thisMonth':
      return { from: startOfMonth(today), to: addDays(startOfMonth(addMonths(today, 1)), -1) }
    case 'lastMonth': {
      const first: string = startOfMonth(addMonths(today, -1))

      return { from: first, to: addDays(startOfMonth(today), -1) }
    }
    default: {
      const monday: string = mondayOf(today)

      return { from: monday, to: addDays(monday, 6) }
    }
  }
}
