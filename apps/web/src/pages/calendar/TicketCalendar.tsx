// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Calendar } from '@/components/ui/organisms/calendar/Calendar'
import type {
  CalendarItem,
  CalendarMarker,
  CalendarUndated,
} from '@/components/ui/organisms/types/calendar.types'
import classes from '@/pages/calendar/Calendar.module.css'
import { CalendarExportButton } from '@/pages/calendar/CalendarExportButton'
import { RescheduleDialog } from '@/pages/calendar/RescheduleDialog'
import type { TicketCalendarProps } from '@/pages/calendar/calendar.types'
import { toBand, toCalendarItem, toMarker } from '@/pages/calendar/calendarItems.utils'
import { useReschedule } from '@/pages/calendar/useReschedule'
import { TypeIcon } from '@/pages/projects/tickets/shared/TypeIcon'
import type { CalendarIssue, CalendarVersion } from '@/types/calendar/calendar.types'
import { todayInZone } from '@/utils/date.utils'

const NO_ISSUES: readonly CalendarIssue[] = []

/**
 * Le calendrier des tickets, commun au projet et à « Mes tickets » : tickets à leur échéance, sprints en bandes,
 * versions en repères, la liste « Sans échéance » à côté. Seul un ticket que la personne peut modifier (le serveur le
 * dit) se glisse sur un autre jour ou passe par « Changer l'échéance ». Au-delà du plafond de lecture, l'écran le dit.
 */
export const TicketCalendar = ({
  projectId,
  request,
  data,
  busy,
  state,
  listHref,
  filters,
}: TicketCalendarProps): ReactElement => {
  const { t } = useTranslation('planning')
  const [target, setTarget] = useState<CalendarIssue | null>(null)
  const reschedule = useReschedule(projectId)
  const today: string = data?.today ?? todayInZone()
  const issues: readonly CalendarIssue[] = data?.issues ?? NO_ISSUES
  const undatedIssues: readonly CalendarIssue[] = data?.undated.issues ?? NO_ISSUES
  const byId: Map<string, CalendarIssue> = new Map(
    [...issues, ...undatedIssues].map((issue: CalendarIssue): [string, CalendarIssue] => [
      issue.id,
      issue,
    ]),
  )
  const toItem = (issue: CalendarIssue): CalendarItem =>
    toCalendarItem(issue, today, <TypeIcon type={issue.type} />)
  const issueOf = (item: CalendarItem): CalendarIssue | null => byId.get(item.id) ?? null

  const undated: CalendarUndated = {
    title: t('calendar.undated.title'),
    items: undatedIssues.map(toItem),
    total: data?.undated.total ?? 0,
    footer: (
      <Link
        to={listHref}
        className={classes['listLink']}
      >
        {t('calendar.undated.link')}
      </Link>
    ),
  }

  return (
    <>
      <Calendar
        label={t('calendar.grid')}
        period={state.period}
        today={today}
        onPeriodChange={state.setPeriod}
        items={issues.filter((issue: CalendarIssue): boolean => issue.dueDate !== null).map(toItem)}
        bands={(data?.sprints ?? []).map(toBand)}
        markers={
          projectId === null
            ? []
            : (data?.versions ?? []).map((version: CalendarVersion): CalendarMarker =>
                toMarker(projectId, version, t('calendar.version', { name: version.name })),
              )
        }
        showPeriods={state.showPeriods}
        onShowPeriods={state.setShowPeriods}
        onMove={(item: CalendarItem, date: string): void => {
          const issue: CalendarIssue | null = issueOf(item)
          if (issue !== null) {
            reschedule.move(issue, date)
          }
        }}
        onRequestMove={(item: CalendarItem): void => setTarget(issueOf(item))}
        undated={undated}
        countLabel={(count: number): string => t('calendar.count', { count })}
        moveLabel={t('calendar.move')}
        announcement={reschedule.announcement}
        busy={busy}
        toolbar={
          <Box className={classes['toolbar']}>
            <Box className={classes['filters']}>{filters}</Box>
            <Box className={classes['actions']}>
              <CalendarExportButton request={request} />
            </Box>
            {data !== undefined && data.total > data.issues.length && (
              <InlineAlert tone="warn">
                {t('calendar.limited', { shown: data.issues.length, total: data.total })}
              </InlineAlert>
            )}
            {reschedule.notice !== null && (
              <Box className={classes['notice']}>
                <InlineAlert tone="danger">{reschedule.notice}</InlineAlert>
                <DefaultButton
                  size="sm"
                  onClick={reschedule.dismiss}
                >
                  {t('calendar.refused.dismiss')}
                </DefaultButton>
              </Box>
            )}
          </Box>
        }
      />
      <RescheduleDialog
        issue={target}
        onCancel={(): void => setTarget(null)}
        onConfirm={(date: string): void => {
          if (target !== null && date !== target.dueDate) {
            reschedule.move(target, date)
          }
          setTarget(null)
        }}
      />
    </>
  )
}
