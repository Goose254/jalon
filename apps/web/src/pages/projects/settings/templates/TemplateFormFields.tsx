// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { ISSUE_PRIORITIES, type IssuePriority } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { RichTextEditor } from '@/components/ui/organisms/editor/RichTextEditor'
import type { EditorSnapshot } from '@/components/ui/organisms/types/editor.types'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import type { TemplateFormFieldsProps } from '@/pages/projects/settings/templates/templates.types'
import ticketClasses from '@/pages/projects/tickets/create/Create.module.css'
import { LabelsInput } from '@/pages/projects/tickets/shared/LabelsInput'
import {
  TEMPLATE_NAME_MAX,
  TEMPLATE_SUMMARY_MAX,
  TEMPLATE_TITLE_PREFIX_MAX,
} from '@/schemas/templates/templates.schemas'
import type { IssueType } from '@/types/workflow/workflow.types'

/** Champs d'un modèle : nom, phrase du choix, type, puis les valeurs qu'il pré-remplit dans la création d'un ticket. */
export const TemplateFormFields = ({
  draft,
  types,
  nameError,
  descriptionError,
  onChange,
}: TemplateFormFieldsProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { t: tickets } = useTranslation('tickets')

  const typeOptions: SelectOption[] = types.map((type: IssueType): SelectOption => ({
    value: type.id,
    label: type.name,
  }))
  const priorityOptions: SelectOption[] = [
    { value: '', label: t('templates.dialog.noPriority') },
    ...ISSUE_PRIORITIES.map((priority: IssuePriority): SelectOption => ({
      value: priority,
      label: tickets(`priority.${priority}`),
    })),
  ]

  return (
    <Box className={classes['form']}>
      <TextField
        label={t('templates.dialog.name')}
        autoComplete="off"
        maxLength={TEMPLATE_NAME_MAX}
        data-autofocus
        value={draft.name}
        error={nameError}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange({ name: event.currentTarget.value })
        }
      />
      <TextField
        label={t('templates.dialog.summary')}
        hint={t('templates.dialog.summaryHint')}
        autoComplete="off"
        maxLength={TEMPLATE_SUMMARY_MAX}
        value={draft.summary}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange({ summary: event.currentTarget.value })
        }
      />
      <SelectField
        label={t('templates.dialog.type')}
        options={typeOptions}
        value={draft.typeId}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          onChange({ typeId: event.currentTarget.value })
        }
      />
      <CheckField
        label={t('templates.dialog.isDefault')}
        hint={t('templates.dialog.isDefaultHint')}
        checked={draft.isDefault}
        onChange={(isDefault: boolean): void => onChange({ isDefault })}
      />
      <TextField
        label={t('templates.dialog.titlePrefix')}
        hint={t('templates.dialog.titlePrefixHint')}
        autoComplete="off"
        maxLength={TEMPLATE_TITLE_PREFIX_MAX}
        value={draft.titlePrefix}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange({ titlePrefix: event.currentTarget.value })
        }
      />
      <Box className={ticketClasses['editorBlock']}>
        <span className={ticketClasses['editorLabel']}>{t('templates.dialog.description')}</span>
        <RichTextEditor
          value={draft.description.document}
          label={t('templates.dialog.description')}
          placeholder={t('templates.dialog.descriptionPlaceholder')}
          members={[]}
          invalid={descriptionError !== undefined}
          onChange={(description: EditorSnapshot): void => onChange({ description })}
        />
        {descriptionError !== undefined && (
          <p className={ticketClasses['error']}>{descriptionError}</p>
        )}
      </Box>
      <SelectField
        label={t('templates.dialog.priority')}
        options={priorityOptions}
        value={draft.priority}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          onChange({ priority: event.currentTarget.value })
        }
      />
      <LabelsInput
        labels={draft.labels}
        onChange={(labels: string[]): void => onChange({ labels })}
      />
    </Box>
  )
}
