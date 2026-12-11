// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { rangeOf } from '@/components/ui/organisms/calendar/calendarPeriod.utils'
import { useCalendarQuery } from '@/hooks/calendar/useCalendarQuery'
import { useIssueFilters } from '@/hooks/issues/useIssueFilters'
import classes from '@/pages/calendar/Calendar.module.css'
import { TicketCalendar } from '@/pages/calendar/TicketCalendar'
import { calendarDefaults, calendarFilters, listHrefOf } from '@/pages/calendar/calendarItems.utils'
import { useCalendarPeriod } from '@/pages/calendar/useCalendarPeriod'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { ROUTES } from '@/router/constants'
import type { CalendarRequest } from '@/types/calendar/calendar.types'
import type { IssueFilters } from '@/types/issues/issues.types'
import { todayInZone } from '@/utils/date.utils'

/**
 * « Mes tickets » en calendrier : les tickets assignés à la personne dans tous les projets qu'elle lit, chacun avec la
 * clé de son projet. Seul l'avancement se filtre ; la période vit dans l'adresse comme celle d'un projet.
 */
export const MyTicketsCalendar = (): ReactElement => {
  const { t } = useTranslation('planning')
  const filters = useIssueFilters(calendarDefaults)
  const state = useCalendarPeriod(todayInZone())
  const shown: IssueFilters = calendarFilters(filters.filters, true)
  const request: CalendarRequest = { projectId: null, ...rangeOf(state.period), filters: shown }
  const calendar = useCalendarQuery(request)

  if (calendar.isError) {
    return (
      <ProjectFailure
        error={calendar.error}
        onRetry={(): void => void calendar.refetch()}
      />
    )
  }

  return (
    <Box className={classes['mine']}>
      <TicketCalendar
        projectId={null}
        request={request}
        data={calendar.data}
        busy={calendar.isFetching}
        state={state}
        listHref={listHrefOf(ROUTES.myTickets, shown)}
        filters={
          <CheckField
            label={t('calendar.filters.hideDone')}
            checked={!(shown.category?.includes('done') ?? false)}
            onChange={(hide: boolean): void =>
              filters.patch({ category: hide ? [] : [...ISSUE_STATUS_CATEGORIES] })
            }
          />
        }
      />
    </Box>
  )
}
