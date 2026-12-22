// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { useTemplatesQuery } from '@/hooks/templates/useTemplatesQuery'
import { templatePatch } from '@/pages/projects/settings/recurrences/recurrences.draft'
import type { TemplateCopyProps } from '@/pages/projects/settings/recurrences/recurrences.types'
import type { IssueTemplate } from '@/types/templates/templates.types'

/** Choix d'un modèle dont le contenu se recopie dans le formulaire ; absent quand le projet n'en a aucun. */
export const TemplateCopy = ({ projectId, onCopy }: TemplateCopyProps): ReactElement | null => {
  const { t } = useTranslation('projectSettings')
  const templates: IssueTemplate[] = useTemplatesQuery(projectId).data ?? []
  const [chosen, setChosen] = useState<string>('')
  if (templates.length === 0) {
    return null
  }
  const options: SelectOption[] = [
    { value: '', label: t('recurrences.dialog.templateNone') },
    ...templates.map((template: IssueTemplate): SelectOption => ({
      value: template.id,
      label: template.name,
    })),
  ]

  return (
    <SelectField
      label={t('recurrences.dialog.template')}
      hint={t('recurrences.dialog.templateHint')}
      options={options}
      value={chosen}
      onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
        const id: string = event.currentTarget.value
        const template: IssueTemplate | undefined = templates.find(
          (candidate: IssueTemplate): boolean => candidate.id === id,
        )
        setChosen(id)
        if (template !== undefined) {
          onCopy(templatePatch(template))
        }
      }}
    />
  )
}
