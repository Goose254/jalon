// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { rangeOf } from '@/components/ui/organisms/calendar/calendarPeriod.utils'
import { useCalendarQuery } from '@/hooks/calendar/useCalendarQuery'
import { useEpicsQuery } from '@/hooks/issues/useEpicsQuery'
import { useIssueFilters } from '@/hooks/issues/useIssueFilters'
import { useWorkflowQuery } from '@/hooks/issues/useProjectDefinitions'
import { useProjectPeople } from '@/hooks/issues/useProjectPeople'
import { TicketCalendar } from '@/pages/calendar/TicketCalendar'
import { calendarDefaults, calendarFilters, listHrefOf } from '@/pages/calendar/calendarItems.utils'
import { useCalendarPeriod } from '@/pages/calendar/useCalendarPeriod'
import { CalendarFilters } from '@/pages/projects/calendar/CalendarFilters'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import shared from '@/pages/projects/releases/shared/Releases.module.css'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { projectPath } from '@/router/constants'
import type { CalendarRequest } from '@/types/calendar/calendar.types'
import type { IssueFilters } from '@/types/issues/issues.types'
import { todayInZone } from '@/utils/date.utils'

/**
 * Onglet « Calendrier » de la planification : les tickets du projet à leur échéance, ses sprints et ses versions, avec
 * les filtres de la liste (responsable, type, epic, terminés). La période et les filtres vivent dans l'adresse.
 */
export const ProjectCalendarTab = (): ReactElement => {
  const { t } = useTranslation('planning')
  const { project } = useProjectContext()
  const filters = useIssueFilters(calendarDefaults)
  const state = useCalendarPeriod(todayInZone())
  const workflow = useWorkflowQuery(project.id)
  const { people } = useProjectPeople(project.id)
  const epics = useEpicsQuery(project.id, workflow.data?.types ?? [])
  const shown: IssueFilters = calendarFilters(filters.filters, false)
  const request: CalendarRequest = {
    projectId: project.id,
    ...rangeOf(state.period),
    filters: shown,
  }
  const calendar = useCalendarQuery(request)

  return (
    <>
      <Box className={shared['head']}>
        <Box>
          <SectionTitle level={2}>{t('calendar.title')}</SectionTitle>
          <p className={shared['headSub']}>{t('calendar.subtitle')}</p>
        </Box>
      </Box>
      {calendar.isError ? (
        <ProjectFailure
          error={calendar.error}
          onRetry={(): void => void calendar.refetch()}
        />
      ) : (
        <TicketCalendar
          projectId={project.id}
          request={request}
          data={calendar.data}
          busy={calendar.isFetching}
          state={state}
          listHref={listHrefOf(projectPath(project.id), shown)}
          filters={
            <CalendarFilters
              filters={filters}
              types={workflow.data?.types ?? []}
              people={people}
              epics={epics.data ?? []}
            />
          }
        />
      )}
    </>
  )
}
