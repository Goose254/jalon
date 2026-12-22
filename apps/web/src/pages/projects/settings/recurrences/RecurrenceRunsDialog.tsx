// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useRecurrenceRunsQuery } from '@/hooks/recurrences/useRecurrenceQueries'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import classes from '@/pages/projects/settings/recurrences/Recurrences.module.css'
import { RunOutcome } from '@/pages/projects/settings/recurrences/RunOutcome'
import type { RecurrenceRunsDialogProps } from '@/pages/projects/settings/recurrences/recurrences.types'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import settingsClasses from '@/pages/projects/settings/shared/Settings.module.css'
import { ticketPath } from '@/router/constants'
import type { RecurrenceRun } from '@/types/recurrences/recurrences.types'
import { formatDateTime } from '@/utils/date.utils'

/** Journal d'une récurrence : quand, le résultat et son motif en clair, et le ticket créé. */
export const RecurrenceRunsDialog = ({
  projectId,
  recurrence,
  opened,
  onClose,
}: RecurrenceRunsDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const runs = useRecurrenceRunsQuery(projectId, opened ? (recurrence?.id ?? null) : null)

  const columns: DataTableColumn<RecurrenceRun>[] = [
    {
      key: 'when',
      header: t('recurrences.runsDialog.when'),
      render: (run: RecurrenceRun): ReactElement => (
        <span className={classes['outcome']}>
          {formatDateTime(run.occurrence ?? run.at)}
          {run.occurrence === null && (
            <span className={classes['when']}>{t('recurrences.manual')}</span>
          )}
        </span>
      ),
    },
    {
      key: 'outcome',
      header: t('recurrences.runsDialog.outcome'),
      render: (run: RecurrenceRun): ReactElement => <RunOutcome run={run} />,
    },
    {
      key: 'ticket',
      header: t('recurrences.runsDialog.ticket'),
      render: ({ issue }: RecurrenceRun): ReactElement =>
        issue === null ? (
          <span className={classes['when']}>{t('recurrences.runsDialog.none')}</span>
        ) : (
          <Link to={ticketPath(projectId, issue.number)}>{issue.key}</Link>
        ),
    },
  ]

  let content: ReactElement
  if (runs.isError) {
    content = <DefinitionError error={runs.error} />
  } else if (runs.data === undefined) {
    content = <TableSkeleton rows={3} />
  } else if (runs.data.length === 0) {
    content = <p className={settingsClasses['note']}>{t('recurrences.runsDialog.empty')}</p>
  } else {
    content = (
      <DataTable
        density="compact"
        columns={columns}
        rows={runs.data}
        getRowKey={(run: RecurrenceRun): string => run.id}
        caption={t('recurrences.runsDialog.caption')}
      />
    )
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      hideConfirm
      title={t('recurrences.runsDialog.title', { name: recurrence?.name ?? '' })}
      confirmLabel={t('recurrences.runsDialog.close')}
      cancelLabel={t('recurrences.runsDialog.close')}
      onConfirm={onClose}
      onCancel={onClose}
    >
      <Box className={settingsClasses['form']}>
        <p className={settingsClasses['note']}>{t('recurrences.runsDialog.text')}</p>
        {content}
      </Box>
    </ConfirmDialog>
  )
}
