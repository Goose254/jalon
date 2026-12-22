// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { RECURRENCE_FAILURES_MAX, type RecurrenceProblem } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/projects/settings/recurrences/Recurrences.module.css'
import { RunOutcome } from '@/pages/projects/settings/recurrences/RunOutcome'
import { recurrenceSentence } from '@/pages/projects/settings/recurrences/recurrences.sentence'
import type { RecurrencesTableProps } from '@/pages/projects/settings/recurrences/recurrences.types'
import settingsClasses from '@/pages/projects/settings/shared/Settings.module.css'
import type { Recurrence } from '@/types/recurrences/recurrences.types'
import { formatDateTime } from '@/utils/date.utils'

/**
 * Récurrences du projet : nom, badges « À corriger » et « En pause » phrase du calendrier et dernière occurrence, prochaine
 * création dans le fuseau de la personne, interrupteur, puis Modifier et le menu des autres actions.
 */
export const RecurrencesTable = ({
  recurrences,
  busy,
  onToggle,
  onEdit,
  onDuplicate,
  onRunNow,
  onRuns,
  onDelete,
}: RecurrencesTableProps): ReactElement => {
  const { t } = useTranslation('projectSettings')

  const columns: DataTableColumn<Recurrence>[] = [
    {
      key: 'recurrence',
      header: t('recurrences.table.recurrence'),
      render: (recurrence: Recurrence): ReactElement => (
        <span className={classes['cell']}>
          <span className={settingsClasses['name']}>
            {recurrence.name}
            {recurrence.problems.length > 0 && (
              <StatusBadge tone="warn">{t('recurrences.toFix')}</StatusBadge>
            )}
            {recurrence.pausedAt !== null && (
              <StatusBadge tone="danger">{t('recurrences.paused')}</StatusBadge>
            )}
          </span>
          <span className={classes['sentence']}>{recurrenceSentence(t, recurrence.schedule)}</span>
          {recurrence.problems.map((problem: RecurrenceProblem): ReactElement => (
            <span
              key={problem}
              className={classes['error']}
            >
              {t(`recurrences.problems.${problem}`)}
            </span>
          ))}
          {recurrence.pausedAt !== null && (
            <span className={classes['sentence']}>
              {t('recurrences.pausedText', {
                when: formatDateTime(recurrence.pausedAt),
                count: RECURRENCE_FAILURES_MAX,
              })}
            </span>
          )}
          <span className={classes['last']}>
            {t('recurrences.table.last')}
            {recurrence.lastRun === null ? (
              <span>{t('recurrences.last.never')}</span>
            ) : (
              <RunOutcome run={recurrence.lastRun} />
            )}
          </span>
        </span>
      ),
    },
    {
      key: 'next',
      header: t('recurrences.table.next'),
      render: (recurrence: Recurrence): ReactElement =>
        recurrence.nextRunAt === null ? (
          <span className={classes['when']}>
            {recurrence.enabled ? t('recurrences.ended') : t('recurrences.next.off')}
          </span>
        ) : (
          <time dateTime={recurrence.nextRunAt}>{formatDateTime(recurrence.nextRunAt)}</time>
        ),
    },
    {
      key: 'enabled',
      header: t('recurrences.table.enabled'),
      render: (recurrence: Recurrence): ReactElement => (
        <SwitchField
          label={t('recurrences.switch')}
          checked={recurrence.enabled}
          disabled={busy}
          onChange={(): void => onToggle(recurrence)}
        />
      ),
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('recurrences.table.actions')}</span>,
      align: 'right',
      render: (recurrence: Recurrence): ReactElement => (
        <Box className={settingsClasses['rowActions']}>
          <DefaultButton
            size="sm"
            aria-label={t('recurrences.edit', { name: recurrence.name })}
            onClick={(): void => onEdit(recurrence)}
          >
            {t('common.edit')}
          </DefaultButton>
          <ActionMenu
            label={t('recurrences.menu', { name: recurrence.name })}
            items={[
              {
                key: 'runNow',
                label: t('recurrences.runNow'),
                onSelect: (): void => onRunNow(recurrence),
              },
              {
                key: 'runs',
                label: t('recurrences.runs'),
                onSelect: (): void => onRuns(recurrence),
              },
              {
                key: 'duplicate',
                label: t('recurrences.duplicate'),
                onSelect: (): void => onDuplicate(recurrence),
              },
              {
                key: 'delete',
                label: t('common.delete'),
                tone: 'danger',
                onSelect: (): void => onDelete(recurrence),
              },
            ]}
          />
        </Box>
      ),
    },
  ]

  return (
    <DataTable
      embedded
      columns={columns}
      rows={recurrences}
      getRowKey={(recurrence: Recurrence): string => recurrence.id}
      caption={t('recurrences.table.caption')}
      isRowMuted={(recurrence: Recurrence): boolean => !recurrence.enabled}
    />
  )
}
