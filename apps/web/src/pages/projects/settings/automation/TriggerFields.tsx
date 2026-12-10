// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AUTOMATION_TRIGGER_TYPES,
  ISSUE_STATUS_CATEGORIES,
  type AutomationTriggerType,
  type IssueStatusCategory,
} from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import classes from '@/pages/projects/settings/automation/Automation.module.css'
import { TRIGGER_LABEL } from '@/pages/projects/settings/automation/automation.constants'
import type {
  NamedRef,
  RuleFieldsProps,
  TriggerDraft,
  ValidationKey,
} from '@/pages/projects/settings/automation/automation.types'
import settingsClasses from '@/pages/projects/settings/shared/Settings.module.css'

/** Déclencheur d'une règle et ses paramètres : statut ou catégorie visés, nombre de jours. */
export const TriggerFields = ({
  draft,
  context,
  errors,
  onChange,
}: RuleFieldsProps): ReactElement => {
  const { t } = useTranslation(['projectSettings', 'tickets'])
  const trigger: TriggerDraft = draft.trigger
  const patch = (change: Partial<TriggerDraft>): void =>
    onChange({ ...draft, trigger: { ...trigger, ...change } })
  const daysKey: ValidationKey | undefined = errors['trigger.days']
  const daysError: string | undefined =
    daysKey === undefined ? undefined : t(`automation.validation.${daysKey}`)

  const typeOptions: SelectOption[] = AUTOMATION_TRIGGER_TYPES.map(
    (type: AutomationTriggerType): SelectOption => ({
      value: type,
      label: t(`automation.triggerTypes.${TRIGGER_LABEL[type]}`),
    }),
  )
  const statusOptions: SelectOption[] = [
    { value: '', label: t('automation.dialog.anyStatus') },
    ...context.statuses.map((status: NamedRef): SelectOption => ({
      value: status.id,
      label: status.name,
    })),
  ]
  const categoryOptions: SelectOption[] = [
    { value: '', label: t('automation.dialog.anyCategory') },
    ...ISSUE_STATUS_CATEGORIES.map((category: IssueStatusCategory): SelectOption => ({
      value: category,
      label: t(`tickets:category.${category}`),
    })),
  ]

  return (
    <Box
      component="fieldset"
      className={settingsClasses['group']}
    >
      <legend className={settingsClasses['groupLabel']}>{t('automation.dialog.trigger')}</legend>
      <SelectField
        label={t('automation.dialog.triggerType')}
        options={typeOptions}
        value={trigger.type}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          patch({ type: event.currentTarget.value as AutomationTriggerType })
        }
      />
      {trigger.type === 'issue.transitioned' && (
        <Box className={classes['row']}>
          <SelectField
            label={t('automation.dialog.toStatus')}
            options={statusOptions}
            value={trigger.toStatusId}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              patch({ toStatusId: event.currentTarget.value })
            }
          />
          <SelectField
            label={t('automation.dialog.toCategory')}
            options={categoryOptions}
            value={trigger.toCategory}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              patch({ toCategory: event.currentTarget.value as IssueStatusCategory | '' })
            }
          />
        </Box>
      )}
      {trigger.type === 'issue.stale' && (
        <TextField
          label={t('automation.dialog.staleDays')}
          hint={t('automation.dialog.scheduledHint')}
          inputMode="numeric"
          value={trigger.days}
          error={daysError}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            patch({ days: event.currentTarget.value })
          }
        />
      )}
      {trigger.type === 'issue.due' && (
        <Box className={classes['row']}>
          <SelectField
            label={t('automation.dialog.dueWhen')}
            options={[
              { value: 'before', label: t('automation.dialog.dueBefore') },
              { value: 'after', label: t('automation.dialog.dueAfter') },
            ]}
            value={trigger.when}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              patch({ when: event.currentTarget.value === 'after' ? 'after' : 'before' })
            }
          />
          <TextField
            label={t('automation.dialog.dueDays')}
            hint={
              trigger.when === 'before'
                ? t('automation.dialog.dueBeforeHint')
                : t('automation.dialog.dueAfterHint')
            }
            inputMode="numeric"
            value={trigger.days}
            error={daysError}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              patch({ days: event.currentTarget.value })
            }
          />
        </Box>
      )}
    </Box>
  )
}
