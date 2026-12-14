// -- Imports bibliothèques --
import { ISSUE_PRIORITIES, type IssuePriority } from '@jalon/shared'

// -- Imports internes --
import type {
  TemplateDraft,
  TemplateTarget,
} from '@/pages/projects/settings/templates/templates.types'
import { TEMPLATE_NAME_MAX } from '@/schemas/templates/templates.schemas'
import type { IssueTemplate, TemplateInput } from '@/types/templates/templates.types'
import type { IssueType } from '@/types/workflow/workflow.types'
import { compareText } from '@/utils/locale.utils'

/** Modèles dans l'ordre de la liste : position, puis nom. */
export const sortedTemplates = (templates: readonly IssueTemplate[]): IssueTemplate[] =>
  [...templates].sort(
    (a: IssueTemplate, b: IssueTemplate): number =>
      a.position - b.position || compareText(a.name, b.name),
  )

/** Nom d'une copie : le nom suivi du suffixe, raccourci pour tenir dans la longueur maximale. */
export const copyName = (name: string, suffix: string): string =>
  `${name.slice(0, TEMPLATE_NAME_MAX - suffix.length)}${suffix}`

/** Formulaire de départ : vide pour une création (premier type qui n'est pas un epic), repris d'un modèle sinon. */
export const draftOf = (
  target: TemplateTarget | null,
  types: readonly IssueType[],
  copySuffix: string,
): TemplateDraft => {
  if (target === null) {
    return {
      name: '',
      summary: '',
      typeId: (types.find((type: IssueType): boolean => !type.isEpic) ?? types[0])?.id ?? '',
      titlePrefix: '',
      description: { document: null, empty: true },
      priority: '',
      labels: [],
      isDefault: false,
    }
  }
  const { template, duplicate } = target

  return {
    name: duplicate ? copyName(template.name, copySuffix) : template.name,
    summary: template.summary,
    typeId: template.typeId,
    titlePrefix: template.titlePrefix,
    description: { document: template.description, empty: template.description === null },
    priority: template.priority ?? '',
    labels: [...template.labels],
    isDefault: duplicate ? false : template.isDefault,
  }
}

/** Corps complet d'un modèle à partir du formulaire ; `name` est le nom déjà validé. */
export const inputOf = (draft: TemplateDraft, name: string): TemplateInput => ({
  name,
  summary: draft.summary.trim(),
  typeId: draft.typeId,
  titlePrefix: draft.titlePrefix,
  description: draft.description.empty ? null : draft.description.document,
  priority:
    ISSUE_PRIORITIES.find((priority: IssuePriority): boolean => priority === draft.priority) ??
    null,
  labels: draft.labels,
  isDefault: draft.isDefault,
})

/** Seuls les champs changés par rapport au modèle enregistré. */
export const changeOf = (input: TemplateInput, template: IssueTemplate): Partial<TemplateInput> =>
  Object.fromEntries(
    (Object.keys(input) as (keyof TemplateInput)[])
      .filter(
        (key: keyof TemplateInput): boolean =>
          JSON.stringify(input[key]) !== JSON.stringify(template[key]),
      )
      .map((key: keyof TemplateInput): [string, unknown] => [key, input[key]]),
  ) as Partial<TemplateInput>
