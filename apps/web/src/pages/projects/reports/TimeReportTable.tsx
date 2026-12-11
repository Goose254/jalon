// -- Imports bibliothèques --
import type { ReactElement, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { formatDuration } from '@jalon/shared'

// -- Imports internes --
import { ProgressMeter } from '@/components/ui/molecules/meters/ProgressMeter'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/projects/reports/Reports.module.css'
import type { TimeReportTableProps } from '@/pages/projects/reports/reports.types'
import { PersonLabel } from '@/pages/projects/tickets/shared/PersonLabel'
import { ticketPath } from '@/router/constants'
import type { TimeReportRow, TimeReportTicket } from '@/types/time/time.types'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/**
 * Tableau du rapport de temps : une ligne par groupe, son temps, une barre rapportée au plus grand groupe, et par
 * ticket ou par epic l'estimation avec son dépassement écrit en toutes lettres.
 */
export const TimeReportTable = ({ projectId, report }: TimeReportTableProps): ReactElement => {
  const { t } = useTranslation('overview')
  const max: number = Math.max(0, ...report.rows.map((row: TimeReportRow): number => row.minutes))
  const estimated: boolean = report.group === 'ticket' || report.group === 'epic'

  const ticketLink = (ticket: TimeReportTicket): ReactNode => (
    <Link to={ticketPath(projectId, ticket.number)}>
      <span className={classes['rowKey']}>{ticket.key}</span> {ticket.title}
    </Link>
  )

  const label = (row: TimeReportRow): ReactNode => {
    switch (report.group) {
      case 'person':
        return (
          <PersonLabel
            person={row.person ?? null}
            emptyText={t('reports.time.unknownPerson')}
          />
        )
      case 'ticket':
        return row.ticket === undefined ? row.key : ticketLink(row.ticket)
      case 'epic':
        return row.epic === undefined || row.epic === null ? (
          <span className={classes['note']}>{t('reports.time.noEpic')}</span>
        ) : (
          ticketLink(row.epic)
        )
      case 'week':
        return t('reports.time.weekOf', { date: formatCalendarDate(row.week ?? row.key, 'medium') })
    }
  }

  const estimate = (row: TimeReportRow): ReactNode => {
    if (row.estimateMinutes === undefined || row.estimateMinutes === null) {
      return t('reports.time.noEstimate')
    }
    const over: number = row.minutes - row.estimateMinutes

    return (
      <>
        {formatDuration(row.estimateMinutes)}
        {over > 0 && (
          <span className={classes['over']}>
            {' '}
            {t('reports.time.over', { value: formatDuration(over) })}
          </span>
        )}
      </>
    )
  }

  const columns: DataTableColumn<TimeReportRow>[] = [
    { key: 'label', header: t(`reports.time.columns.${report.group}`), render: label, grow: true },
    {
      key: 'logged',
      header: t('reports.time.columns.logged'),
      render: (row: TimeReportRow): string => formatDuration(row.minutes),
      align: 'right',
      nowrap: true,
    },
    ...(estimated
      ? [
          {
            key: 'estimate',
            header: t('reports.time.columns.estimate'),
            render: estimate,
            align: 'right' as const,
          },
        ]
      : []),
    {
      key: 'share',
      header: t('reports.time.columns.share'),
      render: (row: TimeReportRow): ReactElement => (
        <span className={classes['share']}>
          <ProgressMeter
            value={row.minutes}
            max={max}
          />
        </span>
      ),
      hideBelow: 520,
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={report.rows}
      getRowKey={(row: TimeReportRow): string => row.key}
      caption={t('reports.time.caption', {
        group: t(`reports.time.groups.${report.group}`).toLowerCase(),
        from: formatCalendarDate(report.from),
        to: formatCalendarDate(report.to),
      })}
      density="compact"
    />
  )
}
