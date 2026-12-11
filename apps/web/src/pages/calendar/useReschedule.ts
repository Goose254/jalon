// -- Imports bibliothèques --
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query'

// -- Imports internes --
import type { Reschedule, RescheduleVariables } from '@/pages/calendar/calendar.types'
import { withDueDate } from '@/pages/calendar/calendarItems.utils'
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import { updateIssue } from '@/services/issues/issues.service'
import type { CalendarData, CalendarIssue } from '@/types/calendar/calendar.types'
import type { Issue } from '@/types/issues/issues.types'
import { formatCalendarDate } from '@/utils/calendarDate.utils'
import { planningErrorKey, type PlanningErrorKey } from '@/utils/planningError.utils'

type Snapshots = [QueryKey, CalendarData | undefined][]

/** Refus que le calendrier explique en propre ; les autres tombent sur le texte générique. */
const REFUSALS: readonly PlanningErrorKey[] = ['forbidden', 'notFound', 'stale', 'invalid']

/**
 * Changer l'échéance d'un ticket depuis le calendrier : la route ordinaire de modification (historique, événements,
 * automatisations et webhooks suivent), avec la version lue. Le calendrier change tout de suite ; un refus remet la
 * copie d'avant et se dit en clair, et le serveur est relu dans tous les cas. `scope` est le projet affiché, `null`
 * pour le calendrier personnel.
 */
export const useReschedule = (scope: string | null): Reschedule => {
  const { t } = useTranslation('planning')
  const client: QueryClient = useQueryClient()
  const [notice, setNotice] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState<string>('')
  const calendarKey: readonly unknown[] = ISSUE_KEYS.calendarAll(scope)

  const mutation = useMutation<Issue, Error, RescheduleVariables, Snapshots>({
    mutationFn: ({ issue, date }: RescheduleVariables): Promise<Issue> =>
      updateIssue(issue.projectId, issue.number, { dueDate: date }, issue.version),
    onMutate: async ({ issue, date }: RescheduleVariables): Promise<Snapshots> => {
      await client.cancelQueries({ queryKey: calendarKey })
      const snapshots: Snapshots = client.getQueriesData<CalendarData>({ queryKey: calendarKey })
      client.setQueriesData<CalendarData>(
        { queryKey: calendarKey },
        (data: CalendarData | undefined): CalendarData | undefined =>
          data === undefined ? data : withDueDate(data, issue, date),
      )

      return snapshots
    },
    onSuccess: (_issue: Issue, { issue, date }: RescheduleVariables): void =>
      setAnnouncement(t('calendar.moved', { key: issue.key, date: formatCalendarDate(date) })),
    onError: (
      error: Error,
      { issue }: RescheduleVariables,
      snapshots: Snapshots | undefined,
    ): void => {
      snapshots?.forEach(([key, data]: [QueryKey, CalendarData | undefined]): void => {
        client.setQueryData(key, data)
      })
      const reason: PlanningErrorKey = planningErrorKey(error)
      const message: string = t(
        `calendar.refused.${REFUSALS.includes(reason) ? reason : 'generic'}` as 'calendar.refused.generic',
        { key: issue.key },
      )
      setNotice(message)
      setAnnouncement(message)
    },
    onSettled: async (
      _data: Issue | undefined,
      _error: Error | null,
      { issue }: RescheduleVariables,
    ): Promise<void> => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ISSUE_KEYS.project(issue.projectId) }),
        client.invalidateQueries({ queryKey: ISSUE_KEYS.cross }),
      ])
    },
  })

  return {
    move: (issue: CalendarIssue, date: string): void => {
      setNotice(null)
      mutation.mutate({ issue, date })
    },
    notice,
    dismiss: (): void => setNotice(null),
    announcement,
  }
}
