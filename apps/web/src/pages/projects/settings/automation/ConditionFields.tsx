// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ISSUE_LABEL_MAX_LENGTH,
  ISSUE_PRIORITIES,
  ISSUE_STATUS_CATEGORIES,
  type IssuePriority,
  type IssueStatusCategory,
} from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import classes from '@/pages/projects/settings/automation/Automation.module.css'
import type {
  ConditionsDraft,
  NamedRef,
  RuleFieldsProps,
} from '@/pages/projects/settings/automation/automation.types'
import { toggled } from '@/pages/projects/settings/automation/automation.utils'
import settingsClasses from '@/pages/projects/settings/shared/Settings.module.css'

/** Conditions d'une règle : toutes doivent tenir ; un groupe sans case cochée ne filtre rien. */
export const ConditionFields = ({ draft, context, onChange }: RuleFieldsProps): ReactElement => {
  const { t } = useTranslation(['projectSettings', 'tickets'])
  const conditions: ConditionsDraft = draft.conditions
  const patch = (change: Partial<ConditionsDraft>): void =>
    onChange({ ...draft, conditions: { ...conditions, ...change } })

  return (
    <Box
      component="fieldset"
      className={settingsClasses['group']}
    >
      <legend className={settingsClasses['groupLabel']}>{t('automation.dialog.conditions')}</legend>
      <p className={settingsClasses['groupHint']}>{t('automation.dialog.conditionsHint')}</p>
      <Box
        component="fieldset"
        className={settingsClasses['group']}
      >
        <legend className={settingsClasses['groupLabel']}>{t('automation.dialog.types')}</legend>
        <Box className={classes['checks']}>
          {context.types.map((type: NamedRef): ReactElement => (
            <CheckField
              key={type.id}
              label={type.name}
              checked={conditions.typeIds.includes(type.id)}
              onChange={(on: boolean): void =>
                patch({ typeIds: toggled(conditions.typeIds, type.id, on) })
              }
            />
          ))}
        </Box>
      </Box>
      <Box
        component="fieldset"
        className={settingsClasses['group']}
      >
        <legend className={settingsClasses['groupLabel']}>
          {t('automation.dialog.priorities')}
        </legend>
        <Box className={classes['checks']}>
          {ISSUE_PRIORITIES.map((priority: IssuePriority): ReactElement => (
            <CheckField
              key={priority}
              label={t(`tickets:priority.${priority}`)}
              checked={conditions.priorities.includes(priority)}
              onChange={(on: boolean): void =>
                patch({ priorities: toggled(conditions.priorities, priority, on) })
              }
            />
          ))}
        </Box>
      </Box>
      <Box
        component="fieldset"
        className={settingsClasses['group']}
      >
        <legend className={settingsClasses['groupLabel']}>
          {t('automation.dialog.categories')}
        </legend>
        <Box className={classes['checks']}>
          {ISSUE_STATUS_CATEGORIES.map((category: IssueStatusCategory): ReactElement => (
            <CheckField
              key={category}
              label={t(`tickets:category.${category}`)}
              checked={conditions.categories.includes(category)}
              onChange={(on: boolean): void =>
                patch({ categories: toggled(conditions.categories, category, on) })
              }
            />
          ))}
        </Box>
      </Box>
      <Box className={classes['row']}>
        <TextField
          label={t('automation.dialog.label')}
          autoComplete="off"
          maxLength={ISSUE_LABEL_MAX_LENGTH}
          value={conditions.label}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            patch({ label: event.currentTarget.value })
          }
        />
        <SelectField
          label={t('automation.dialog.subtask')}
          options={[
            { value: '', label: t('automation.dialog.subtaskAny') },
            { value: 'yes', label: t('automation.dialog.subtaskYes') },
            { value: 'no', label: t('automation.dialog.subtaskNo') },
          ]}
          value={conditions.subtask}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            patch({ subtask: event.currentTarget.value as ConditionsDraft['subtask'] })
          }
        />
      </Box>
      <CheckField
        label={t('automation.dialog.unassigned')}
        checked={conditions.unassigned}
        onChange={(unassigned: boolean): void => patch({ unassigned })}
      />
    </Box>
  )
}
