// -- Imports bibliothèques --
import { useSearchParams } from 'react-router'

// -- Imports internes --
import {
  periodFromParams,
  periodParams,
} from '@/components/ui/organisms/calendar/calendarPeriod.utils'
import type { CalendarPeriod } from '@/components/ui/organisms/types/calendar.types'
import type { CalendarPeriodState } from '@/pages/calendar/calendar.types'

/** Paramètre d'adresse de l'affichage des périodes en barres. */
export const PERIODS_PARAM: string = 'periodes'

/**
 * Période affichée (`?mois=2026-12` ou `?semaine=2026-W50`) et affichage des périodes, lus et écrits dans l'adresse :
 * le calendrier se partage et survit à un rechargement. Chaque écriture remplace l'entrée d'historique et garde les
 * autres paramètres (les filtres).
 */
export const useCalendarPeriod = (today: string): CalendarPeriodState => {
  const [search, setSearch] = useSearchParams()

  const write = (params: Record<string, string | null>): void =>
    setSearch(
      (previous: URLSearchParams): URLSearchParams => {
        const next: URLSearchParams = new URLSearchParams(previous)
        for (const [name, value] of Object.entries(params)) {
          if (value === null) {
            next.delete(name)
          } else {
            next.set(name, value)
          }
        }

        return next
      },
      { replace: true },
    )

  return {
    period: periodFromParams(search, today),
    setPeriod: (period: CalendarPeriod): void => write(periodParams(period)),
    showPeriods: search.get(PERIODS_PARAM) === '1',
    setShowPeriods: (show: boolean): void => write({ [PERIODS_PARAM]: show ? '1' : null }),
  }
}
