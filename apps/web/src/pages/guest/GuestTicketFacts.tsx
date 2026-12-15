// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/guest/Guest.module.css'
import type { GuestTicketFactsProps } from '@/pages/guest/types'
import { formatCalendarDate } from '@/utils/calendarDate.utils'
import { formatRelative } from '@/utils/date.utils'

/** Ce que l'invité sait du ticket : projet, type, priorité, échéance, responsable (son nom seul) et dates. */
export const GuestTicketFacts = ({ ticket }: GuestTicketFactsProps): ReactElement => {
  const { t } = useTranslation(['guests', 'tickets'])
  const facts: readonly [string, string][] = [
    [t('space.ticket.project'), ticket.projectName],
    [t('space.ticket.type'), ticket.typeName],
    [t('space.ticket.priority'), t(`tickets:priority.${ticket.priority}`)],
    [
      t('space.ticket.dueDate'),
      ticket.dueDate === null ? t('space.ticket.noDueDate') : formatCalendarDate(ticket.dueDate),
    ],
    [t('space.ticket.assignee'), ticket.assigneeName ?? t('space.ticket.unassigned')],
    [t('space.ticket.created'), formatRelative(ticket.createdAt)],
    [t('space.ticket.updated'), formatRelative(ticket.updatedAt)],
  ]

  return (
    <dl className={classes['facts']}>
      {facts.map(([label, value]: [string, string]): ReactElement => (
        <Box
          key={label}
          className={classes['fact']}
        >
          <dt>{label}</dt>
          <dd>{value}</dd>
        </Box>
      ))}
    </dl>
  )
}
