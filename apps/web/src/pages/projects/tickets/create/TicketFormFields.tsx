// -- Imports bibliothèques --
import type { ChangeEvent, KeyboardEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import {
  EPIC_COLORS,
  ISSUE_PRIORITIES,
  ISSUE_TITLE_MAX,
  type EpicColor,
  type IssuePriority,
} from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { AssigneePicker } from '@/components/ui/molecules/pickers/AssigneePicker'
import { ToneSwatches } from '@/components/ui/molecules/pickers/ToneSwatches'
import { RichTextEditor } from '@/components/ui/organisms/editor/RichTextEditor'
import type { EditorSnapshot } from '@/components/ui/organisms/types/editor.types'
import { useSelfAssignee } from '@/hooks/issues/useSelfAssignee'
import { usePageRefOptions } from '@/hooks/spaces/usePageRefOptions'
import classes from '@/pages/projects/tickets/create/Create.module.css'
import { PlanningFormFields } from '@/pages/projects/tickets/create/PlanningFormFields'
import type { TicketFormFieldsProps } from '@/pages/projects/tickets/create/create.types'
import { CustomFieldInput } from '@/pages/projects/tickets/shared/CustomFieldInput'
import { LabelsInput } from '@/pages/projects/tickets/shared/LabelsInput'
import { applicableFields } from '@/pages/projects/tickets/shared/custom.utils'
import type { CustomInput } from '@/pages/projects/tickets/shared/shared.types'
import type { FieldDefinition, IssueType } from '@/types/issues/definitions.types'
import type { Issue, UserRef } from '@/types/issues/issues.types'

/** Champs du formulaire de création : socle commun, puis les champs personnalisés du type choisi. */
export const TicketFormFields = ({
  project,
  form,
  errors,
  workflow,
  fields,
  people,
  epics,
  searchIssues,
  onChange,
  onSubmit,
  templatePicker,
  descriptionKey,
}: TicketFormFieldsProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const pageRef = usePageRefOptions()
  const type: IssueType | undefined = workflow.types.find(
    (candidate: IssueType): boolean => candidate.id === form.typeId,
  )
  const custom: FieldDefinition[] = applicableFields(fields, form.typeId)
  const self = useSelfAssignee(project.permissions, form.assigneeId === '' ? null : form.assigneeId)

  const typeOptions: SelectOption[] = workflow.types.map((candidate: IssueType): SelectOption => ({
    value: candidate.id,
    label: candidate.name,
  }))
  const priorityOptions: SelectOption[] = ISSUE_PRIORITIES.map(
    (priority: IssuePriority): SelectOption => ({
      value: priority,
      label: t(`priority.${priority}`),
    }),
  )
  const parentOptions: SelectOption[] = [
    { value: '', label: t('fields.noParent') },
    ...epics.map((epic: Issue): SelectOption => ({
      value: epic.id,
      label: `${epic.key} ${epic.title}`,
    })),
  ]

  return (
    <Box className={classes['form']}>
      <SelectField
        label={t('fields.type')}
        options={typeOptions}
        value={form.typeId}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          onChange({ typeId: event.currentTarget.value })
        }
      />
      {templatePicker}
      <TextField
        label={`${t('fields.title')} ${t('fields.requiredMark')}`}
        required
        data-autofocus
        maxLength={ISSUE_TITLE_MAX}
        value={form.title}
        error={errors['title']}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange({ title: event.currentTarget.value })
        }
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
          if (event.key === 'Enter') {
            event.preventDefault()
            onSubmit()
          }
        }}
      />
      <Box className={classes['editorBlock']}>
        <span className={classes['editorLabel']}>{t('fields.description')}</span>
        <RichTextEditor
          key={descriptionKey}
          value={form.description.document}
          label={t('fields.description')}
          placeholder={t('description.placeholder')}
          members={people}
          searchIssues={searchIssues}
          pageRef={pageRef}
          invalid={errors['description'] !== undefined}
          onChange={(snapshot: EditorSnapshot): void => onChange({ description: snapshot })}
          onSubmit={onSubmit}
        />
        {errors['description'] !== undefined && (
          <p className={classes['error']}>{errors['description']}</p>
        )}
      </Box>
      <Box className={classes['pair']}>
        <SelectField
          label={t('fields.priority')}
          options={priorityOptions}
          value={form.priority}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({ priority: event.currentTarget.value })
          }
        />
        <Box className={classes['assignee']}>
          <AssigneePicker
            projectId={project.id}
            label={t('fields.assignee')}
            value={form.assigneeId === '' ? null : form.assigneeId}
            self={self.person}
            unassignedLabel={t('fields.unassigned')}
            onChange={(person: UserRef | null): void => onChange({ assigneeId: person?.id ?? '' })}
          />
          {self.person !== null && (
            <SecondaryButton
              size="sm"
              className={classes['assignSelf']}
              onClick={(): void => onChange({ assigneeId: self.person?.id ?? '' })}
            >
              {t('fields.assignToMe')}
            </SecondaryButton>
          )}
        </Box>
        {type?.isEpic !== true && epics.length > 0 && (
          <SelectField
            label={t('fields.parent')}
            options={parentOptions}
            value={form.parentId}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              onChange({ parentId: event.currentTarget.value })
            }
          />
        )}
        <TextField
          type="date"
          label={t('fields.dueDate')}
          value={form.dueDate}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            onChange({ dueDate: event.currentTarget.value })
          }
        />
      </Box>
      {type?.isEpic === true && (
        <Box className={classes['editorBlock']}>
          <span
            className={classes['editorLabel']}
            aria-hidden="true"
          >
            {t('fields.epicColor')}
          </span>
          <ToneSwatches
            label={t('fields.epicColor')}
            noneLabel={t('fields.noEpicColor')}
            colors={EPIC_COLORS}
            value={form.epicColor}
            onChange={(epicColor: EpicColor | null): void => onChange({ epicColor })}
          />
        </Box>
      )}
      <PlanningFormFields
        project={project}
        isEpic={type?.isEpic === true}
        points={form.points}
        fixVersionId={form.fixVersionId}
        sprintId={form.sprintId}
        error={errors['points']}
        onChange={onChange}
      />
      <LabelsInput
        labels={form.labels}
        onChange={(labels: string[]): void => onChange({ labels })}
      />
      {custom.map((field: FieldDefinition): ReactElement => (
        <CustomFieldInput
          key={field.id}
          field={field}
          value={form.custom[field.key] ?? (field.kind === 'multi_select' ? [] : '')}
          error={errors[field.key]}
          onChange={(value: CustomInput): void =>
            onChange({ custom: { ...form.custom, [field.key]: value } })
          }
        />
      ))}
    </Box>
  )
}
