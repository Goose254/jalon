// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ISSUE_PRIORITIES,
  ISSUE_TITLE_MAX,
  RECURRENCE_ASSIGNEE_TARGETS,
  type IssuePriority,
  type RecurrenceAssigneeTarget,
} from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { AssigneePicker } from '@/components/ui/molecules/pickers/AssigneePicker'
import { RichTextEditor } from '@/components/ui/organisms/editor/RichTextEditor'
import type { EditorSnapshot } from '@/components/ui/organisms/types/editor.types'
import classes from '@/pages/projects/settings/recurrences/Recurrences.module.css'
import type { TicketFieldsProps } from '@/pages/projects/settings/recurrences/recurrences.types'
import settingsClasses from '@/pages/projects/settings/shared/Settings.module.css'
import ticketClasses from '@/pages/projects/tickets/create/Create.module.css'
import { LabelsInput } from '@/pages/projects/tickets/shared/LabelsInput'
import type { UserRef } from '@/types/issues/issues.types'
import type { IssueType } from '@/types/workflow/workflow.types'

const ASSIGNEE_LABEL = {
  nobody: 'recurrences.dialog.assigneeNobody',
  lead: 'recurrences.dialog.assigneeLead',
  user: 'recurrences.dialog.assigneeUser',
} as const satisfies Record<RecurrenceAssigneeTarget, string>

/** Le ticket que la récurrence crée : type, titre et ses variables, contenu, responsable, échéance, et l'attente du précédent. */
export const TicketFields = ({
  projectId,
  types,
  draft,
  errors,
  onChange,
}: TicketFieldsProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { t: tickets } = useTranslation('tickets')

  const known: boolean = types.some((type: IssueType): boolean => type.id === draft.typeId)

  return (
    <Box
      component="fieldset"
      className={settingsClasses['group']}
    >
      <legend className={settingsClasses['groupLabel']}>{t('recurrences.dialog.ticket')}</legend>
      <SelectField
        label={t('recurrences.dialog.type')}
        options={[
          ...(known ? [] : [{ value: draft.typeId, label: '', disabled: true }]),
          ...types.map((type: IssueType): SelectOption => ({ value: type.id, label: type.name })),
        ]}
        value={draft.typeId}
        error={errors.type}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          onChange({ typeId: event.currentTarget.value })
        }
      />
      <TextField
        label={t('recurrences.dialog.ticketTitle')}
        hint={t('recurrences.dialog.titleHint')}
        autoComplete="off"
        maxLength={ISSUE_TITLE_MAX}
        value={draft.title}
        error={errors.title}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange({ title: event.currentTarget.value })
        }
      />
      <Box className={ticketClasses['editorBlock']}>
        <span className={ticketClasses['editorLabel']}>
          {t('recurrences.dialog.ticketDescription')}
        </span>
        <RichTextEditor
          value={draft.description.document}
          label={t('recurrences.dialog.ticketDescription')}
          placeholder={t('recurrences.dialog.descriptionPlaceholder')}
          members={[]}
          invalid={errors.description !== undefined}
          onChange={(description: EditorSnapshot): void => onChange({ description })}
        />
        {errors.description !== undefined && (
          <p className={classes['error']}>{errors.description}</p>
        )}
      </Box>
      <Box className={classes['row']}>
        <SelectField
          label={t('recurrences.dialog.priority')}
          options={ISSUE_PRIORITIES.map((priority: IssuePriority): SelectOption => ({
            value: priority,
            label: tickets(`priority.${priority}`),
          }))}
          value={draft.priority}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({ priority: event.currentTarget.value as IssuePriority })
          }
        />
        <TextField
          label={t('recurrences.dialog.dueDays')}
          hint={t('recurrences.dialog.dueDaysHint')}
          inputMode="numeric"
          autoComplete="off"
          value={draft.dueDays}
          error={errors.dueDays}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            onChange({ dueDays: event.currentTarget.value })
          }
        />
      </Box>
      <LabelsInput
        labels={draft.labels}
        onChange={(labels: string[]): void => onChange({ labels })}
      />
      <Box className={classes['row']}>
        <SelectField
          label={t('recurrences.dialog.assignee')}
          options={RECURRENCE_ASSIGNEE_TARGETS.map(
            (target: RecurrenceAssigneeTarget): SelectOption => ({
              value: target,
              label: t(ASSIGNEE_LABEL[target]),
            }),
          )}
          value={draft.assigneeTo}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({ assigneeTo: event.currentTarget.value as RecurrenceAssigneeTarget })
          }
        />
        {draft.assigneeTo === 'user' && (
          <AssigneePicker
            projectId={projectId}
            label={t('recurrences.dialog.person')}
            value={draft.assignee?.id ?? null}
            current={draft.assignee}
            self={null}
            error={errors.person}
            onChange={(assignee: UserRef | null): void => onChange({ assignee })}
          />
        )}
      </Box>
      <CheckField
        label={t('recurrences.dialog.waitForPrevious')}
        hint={t('recurrences.dialog.waitForPreviousHint')}
        checked={draft.waitForPrevious}
        onChange={(waitForPrevious: boolean): void => onChange({ waitForPrevious })}
      />
    </Box>
  )
}
