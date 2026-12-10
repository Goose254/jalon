// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import automationClasses from '@/pages/projects/settings/automation/Automation.module.css'
import { LastRun } from '@/pages/projects/settings/automation/LastRun'
import { ruleSentence } from '@/pages/projects/settings/automation/automation.sentence'
import type { RulesTableProps } from '@/pages/projects/settings/automation/automation.types'
import { MoveButtons } from '@/pages/projects/settings/shared/MoveButtons'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import type { AutomationRule } from '@/types/automation/automation.types'

/**
 * Règles du projet : nom, badge « À corriger » et phrase lisible, interrupteur, dernière exécution, ordre, puis
 * Modifier et le menu des autres actions.
 */
export const RulesTable = ({
  rules,
  context,
  busy,
  onMove,
  onToggle,
  onEdit,
  onDuplicate,
  onRuns,
  onDelete,
}: RulesTableProps): ReactElement => {
  const { t } = useTranslation(['projectSettings', 'tickets'])

  const columns: DataTableColumn<AutomationRule>[] = [
    {
      key: 'rule',
      header: t('automation.table.rule'),
      render: (rule: AutomationRule): ReactElement => (
        <span className={automationClasses['ruleCell']}>
          <span className={classes['name']}>
            {rule.name}
            {rule.problems.length > 0 && (
              <StatusBadge tone="warn">{t('automation.toFix')}</StatusBadge>
            )}
          </span>
          <span className={automationClasses['sentence']}>{ruleSentence(t, rule, context)}</span>
          {rule.problems.map((problem: AutomationRule['problems'][number]): ReactElement => (
            <span
              key={problem}
              className={automationClasses['error']}
            >
              {t(`automation.problems.${problem}`)}
            </span>
          ))}
        </span>
      ),
    },
    {
      key: 'enabled',
      header: t('automation.table.enabled'),
      render: (rule: AutomationRule): ReactElement => (
        <SwitchField
          label={t('automation.switch')}
          checked={rule.enabled}
          disabled={busy}
          onChange={(): void => onToggle(rule)}
        />
      ),
    },
    {
      key: 'lastRun',
      header: t('automation.table.lastRun'),
      hideBelow: 720,
      render: (rule: AutomationRule): ReactElement => <LastRun run={rule.lastRun} />,
    },
    {
      key: 'order',
      header: t('automation.table.order'),
      render: (rule: AutomationRule): ReactElement => (
        <MoveButtons
          name={rule.name}
          first={rules.indexOf(rule) === 0}
          last={rules.indexOf(rule) === rules.length - 1}
          onMove={(delta: -1 | 1): void => onMove(rule, delta)}
        />
      ),
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('automation.table.actions')}</span>,
      align: 'right',
      render: (rule: AutomationRule): ReactElement => (
        <Box className={classes['rowActions']}>
          <DefaultButton
            size="sm"
            aria-label={t('automation.edit', { name: rule.name })}
            onClick={(): void => onEdit(rule)}
          >
            {t('common.edit')}
          </DefaultButton>
          <ActionMenu
            label={t('automation.menu', { name: rule.name })}
            items={[
              {
                key: 'duplicate',
                label: t('automation.duplicate'),
                onSelect: (): void => onDuplicate(rule),
              },
              { key: 'runs', label: t('automation.runs'), onSelect: (): void => onRuns(rule) },
              {
                key: 'delete',
                label: t('common.delete'),
                tone: 'danger',
                onSelect: (): void => onDelete(rule),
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
      rows={rules}
      getRowKey={(rule: AutomationRule): string => rule.id}
      caption={t('automation.table.caption')}
      isRowMuted={(rule: AutomationRule): boolean => !rule.enabled}
    />
  )
}
