// -- Imports internes --
import type {
  TemplateApplication,
  TemplateTrace,
  TicketForm,
} from '@/pages/projects/tickets/create/create.types'
import type { IssueTemplate } from '@/types/templates/templates.types'

/** Priorité d'un ticket créé sans en choisir une. */
export const BLANK_PRIORITY: string = 'medium'

/** Trace d'un formulaire neuf : aucun modèle appliqué, rien de saisi. */
export const EMPTY_TRACE: TemplateTrace = {
  templateId: null,
  priority: BLANK_PRIORITY,
  labels: [],
  titleEdited: false,
  descriptionEdited: false,
}

/** Modèles d'un type, dans l'ordre de la liste. */
export const templatesOfType = (
  templates: readonly IssueTemplate[],
  typeId: string,
): IssueTemplate[] =>
  templates.filter((template: IssueTemplate): boolean => template.typeId === typeId)

/** Modèle par défaut d'un type ; nul quand le type n'en a pas. */
export const defaultTemplateOf = (
  templates: readonly IssueTemplate[],
  typeId: string,
): IssueTemplate | null =>
  templates.find(
    (template: IssueTemplate): boolean => template.typeId === typeId && template.isDefault,
  ) ?? null

const lower = (label: string): string => label.toLowerCase()

/**
 * Vrai quand appliquer `next` changerait un titre ou une description modifiés à la main depuis le dernier modèle :
 * c'est le seul cas où le formulaire demande confirmation.
 */
export const replacesTypedContent = (
  form: TicketForm,
  trace: TemplateTrace,
  next: IssueTemplate | null,
): boolean => {
  const titleChanges: boolean = trace.titleEdited && form.title !== (next?.titlePrefix ?? '')
  const descriptionChanges: boolean =
    trace.descriptionEdited && !(form.description.empty && (next?.description ?? null) === null)

  return titleChanges || descriptionChanges
}

/**
 * Applique `next` (ou aucun modèle) au formulaire. Le titre et la description suivent le modèle, sauf ceux modifiés
 * à la main quand `keepTyped` est vrai. La priorité suit le modèle tant qu'elle vaut encore celle du modèle
 * précédent ; les étiquettes ajoutées à la main restent, celles du modèle précédent sont remplacées.
 */
export const applyTemplate = (
  form: TicketForm,
  trace: TemplateTrace,
  next: IssueTemplate | null,
  keepTyped: boolean,
): TemplateApplication => {
  const keepTitle: boolean = keepTyped && trace.titleEdited
  const keepDescription: boolean = keepTyped && trace.descriptionEdited
  const priority: string = next?.priority ?? BLANK_PRIORITY
  const previous: Set<string> = new Set(trace.labels.map(lower))
  const added: string[] = form.labels.filter(
    (label: string): boolean => !previous.has(lower(label)),
  )
  const provided: string[] = next?.labels ?? []
  const taken: Set<string> = new Set(provided.map(lower))
  const description: TicketForm['description'] = {
    document: next?.description ?? null,
    empty: (next?.description ?? null) === null,
  }

  return {
    patch: {
      ...(keepTitle ? {} : { title: next?.titlePrefix ?? '' }),
      ...(keepDescription ? {} : { description }),
      priority: form.priority === trace.priority ? priority : form.priority,
      labels: [...provided, ...added.filter((label: string): boolean => !taken.has(lower(label)))],
    },
    trace: {
      templateId: next?.id ?? null,
      priority,
      labels: provided,
      titleEdited: keepTitle,
      descriptionEdited: keepDescription,
    },
    descriptionReplaced: !keepDescription,
  }
}
