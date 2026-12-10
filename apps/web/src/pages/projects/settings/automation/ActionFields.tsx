// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AUTOMATION_ACTION_TYPES,
  AUTOMATION_ASSIGN_TARGETS,
  AUTOMATION_COMMENT_MAX,
  AUTOMATION_NOTIFY_TARGETS,
  ISSUE_LABEL_MAX_LENGTH,
  ISSUE_PRIORITIES,
  type AutomationActionType,
  type AutomationAssignTarget,
  type AutomationNotifyTarget,
  type IssuePriority,
} from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import classes from '@/pages/projects/settings/automation/Automation.module.css'
import { ACTION_LABEL } from '@/pages/projects/settings/automation/automation.constants'
import type {
  ActionFieldsProps,
  NamedRef,
  PersonRef,
  ValidationKey,
} from '@/pages/projects/settings/automation/automation.types'

/** Type d'une action et ses paramètres : cible, statut, priorité, étiquette, nombre de jours ou texte. */
export const ActionFields = ({
  action,
  index,
  context,
  errors,
  onChange,
}: ActionFieldsProps): ReactElement => {
  const { t } = useTranslation(['projectSettings', 'tickets'])
  const errorOf = (field: string): string | undefined => {
    const message: ValidationKey | undefined = errors[`actions.${String(index)}.${field}`]

    return message === undefined
      ? undefined
      : t(`automation.validation.${message}`, { max: AUTOMATION_COMMENT_MAX })
  }

  const typeOptions: SelectOption[] = AUTOMATION_ACTION_TYPES.map(
    (type: AutomationActionType): SelectOption => ({
      value: type,
      label: t(`automation.actionTypes.${ACTION_LABEL[type]}`),
    }),
  )
  const targetOptions: SelectOption[] =
    action.type === 'assign'
      ? AUTOMATION_ASSIGN_TARGETS.map((to: AutomationAssignTarget): SelectOption => ({
          value: to,
          label: t(`automation.assignTargets.${to}`),
        }))
      : AUTOMATION_NOTIFY_TARGETS.map((to: AutomationNotifyTarget): SelectOption => ({
          value: to,
          label: t(`automation.notifyTargets.${to}`),
        }))
  const personOptions: SelectOption[] = [
    { value: '', label: t('automation.dialog.choosePerson') },
    ...context.people.map((person: PersonRef): SelectOption => ({
      value: person.id,
      label: person.displayName,
    })),
  ]
  const statusOptions: SelectOption[] = [
    { value: '', label: t('automation.dialog.chooseStatus') },
    ...context.statuses.map((status: NamedRef): SelectOption => ({
      value: status.id,
      label: status.name,
    })),
  ]

  return (
    <Box className={classes['row']}>
      <SelectField
        label={t('automation.dialog.actionType')}
        options={typeOptions}
        value={action.type}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          onChange({ type: event.currentTarget.value as AutomationActionType, to: 'lead' })
        }
      />
      {(action.type === 'assign' || action.type === 'notify') && (
        <SelectField
          label={t('automation.dialog.target')}
          options={targetOptions}
          value={action.to}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({ to: event.currentTarget.value })
          }
        />
      )}
      {(action.type === 'assign' || action.type === 'notify') && action.to === 'user' && (
        <SelectField
          label={t('automation.dialog.person')}
          options={personOptions}
          value={action.userId}
          error={errorOf('userId')}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({ userId: event.currentTarget.value })
          }
        />
      )}
      {action.type === 'transition' && (
        <SelectField
          label={t('automation.dialog.status')}
          options={statusOptions}
          value={action.statusId}
          error={errorOf('statusId')}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({ statusId: event.currentTarget.value })
          }
        />
      )}
      {action.type === 'priority' && (
        <SelectField
          label={t('automation.dialog.priority')}
          options={ISSUE_PRIORITIES.map((priority: IssuePriority): SelectOption => ({
            value: priority,
            label: t(`tickets:priority.${priority}`),
          }))}
          value={action.priority}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({ priority: event.currentTarget.value as IssuePriority })
          }
        />
      )}
      {(action.type === 'label.add' || action.type === 'label.remove') && (
        <TextField
          label={t('automation.dialog.labelName')}
          autoComplete="off"
          maxLength={ISSUE_LABEL_MAX_LENGTH}
          value={action.label}
          error={errorOf('label')}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            onChange({ label: event.currentTarget.value })
          }
        />
      )}
      {action.type === 'due' && (
        <TextField
          label={t('automation.dialog.days')}
          inputMode="numeric"
          value={action.days}
          error={errorOf('days')}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            onChange({ days: event.currentTarget.value })
          }
        />
      )}
      {action.type === 'comment' && (
        <TextAreaField
          label={t('automation.dialog.text')}
          hint={t('automation.dialog.textHint', { max: AUTOMATION_COMMENT_MAX })}
          value={action.text}
          error={errorOf('text')}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
            onChange({ text: event.currentTarget.value })
          }
        />
      )}
    </Box>
  )
}
