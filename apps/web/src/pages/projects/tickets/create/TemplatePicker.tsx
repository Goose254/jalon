// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import type { TemplatePickerProps } from '@/pages/projects/tickets/create/create.types'
import type { IssueTemplate } from '@/types/templates/templates.types'

/** Choix du modèle parmi ceux du type choisi ; absent quand le type n'en a aucun. La phrase du modèle choisi sert d'aide. */
export const TemplatePicker = ({
  templates,
  templateId,
  onSelect,
}: TemplatePickerProps): ReactElement | null => {
  const { t } = useTranslation('tickets')
  if (templates.length === 0) {
    return null
  }
  const chosen: IssueTemplate | undefined = templates.find(
    (template: IssueTemplate): boolean => template.id === templateId,
  )
  const options: SelectOption[] = [
    { value: '', label: t('create.template.none') },
    ...templates.map((template: IssueTemplate): SelectOption => ({
      value: template.id,
      label: template.name,
    })),
  ]

  return (
    <SelectField
      label={t('create.template.label')}
      options={options}
      value={chosen?.id ?? ''}
      hint={chosen === undefined || chosen.summary === '' ? undefined : chosen.summary}
      onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
        onSelect(event.currentTarget.value === '' ? null : event.currentTarget.value)
      }
    />
  )
}
