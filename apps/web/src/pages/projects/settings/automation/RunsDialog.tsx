// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAutomationRunsQuery } from '@/hooks/automation/useAutomationQueries'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import classes from '@/pages/projects/settings/automation/Automation.module.css'
import type { RunsDialogProps } from '@/pages/projects/settings/automation/automation.types'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import settingsClasses from '@/pages/projects/settings/shared/Settings.module.css'
import type { AutomationRun } from '@/types/automation/automation.types'
import { formatDateTime } from '@/utils/date.utils'

/** Journal d'une règle : ses dernières exécutions, réussies ou échouées avec leur motif en clair. */
export const RunsDialog = ({ projectId, rule, opened, onClose }: RunsDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const runs = useAutomationRunsQuery(projectId, opened ? (rule?.id ?? null) : null)

  const columns: DataTableColumn<AutomationRun>[] = [
    {
      key: 'issue',
      header: t('automation.runsDialog.issue'),
      render: (run: AutomationRun): ReactElement => (
        <span className={classes['lastRun']}>
          <span>{run.issueKey}</span>
          <span className={classes['when']}>{formatDateTime(run.at)}</span>
        </span>
      ),
    },
    {
      key: 'outcome',
      header: t('automation.runsDialog.outcome'),
      render: (run: AutomationRun): ReactElement => (
        <span className={classes['outcome']}>
          <StatusBadge tone={run.outcome === 'ok' ? 'ok' : 'danger'}>
            {t(`automation.lastRun.${run.outcome}`)}
          </StatusBadge>
          {run.reason !== null && (
            <span className={classes['when']}>{t(`automation.failures.${run.reason}`)}</span>
          )}
        </span>
      ),
    },
  ]

  let content: ReactElement
  if (runs.isError) {
    content = <DefinitionError error={runs.error} />
  } else if (runs.data === undefined) {
    content = <TableSkeleton rows={3} />
  } else if (runs.data.length === 0) {
    content = <p className={settingsClasses['note']}>{t('automation.runsDialog.empty')}</p>
  } else {
    content = (
      <DataTable
        density="compact"
        columns={columns}
        rows={runs.data}
        getRowKey={(run: AutomationRun): string => run.id}
        caption={t('automation.runsDialog.caption')}
      />
    )
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      hideConfirm
      title={t('automation.runsDialog.title', { name: rule?.name ?? '' })}
      confirmLabel={t('automation.runsDialog.close')}
      cancelLabel={t('automation.runsDialog.close')}
      onConfirm={onClose}
      onCancel={onClose}
    >
      <Box className={settingsClasses['form']}>
        <p className={settingsClasses['note']}>{t('automation.runsDialog.text')}</p>
        {content}
      </Box>
    </ConfirmDialog>
  )
}
