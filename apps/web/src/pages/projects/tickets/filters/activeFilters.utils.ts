// -- Imports bibliothèques --
// -- Imports internes --
import { ME_VALUE, NONE_VALUE } from '@/pages/projects/tickets/filters/filters.constants'
import type {
  ChipLookup,
  ChipText,
  FilterChip,
} from '@/pages/projects/tickets/filters/filters.types'
import type {
  FieldDefinition,
  FieldOption,
  IssueStatus,
  IssueType,
} from '@/types/issues/definitions.types'
import type { Issue, IssueFilters, UserRef } from '@/types/issues/issues.types'
import type { Project } from '@/types/projects/projects.types'
import type { SprintChoice, Version } from '@/types/releases/releases.types'
import { formatShortDate } from '@/utils/date.utils'

type ListName =
  | 'status'
  | 'type'
  | 'priority'
  | 'assignee'
  | 'reporter'
  | 'label'
  | 'category'
  | 'project'
  | 'sprint'
  | 'version'

const LIST_NAMES: readonly ListName[] = [
  'status',
  'type',
  'priority',
  'assignee',
  'reporter',
  'label',
  'category',
  'project',
  'sprint',
  'version',
]

/** Nombre de catégories : toutes à la fois ne restreignent rien. */
const CATEGORY_COUNT: number = 3

/** Texte d'une valeur d'une liste de filtres : un nom quand la valeur est un identifiant que l'on connaît. */
const listValueText = (
  name: ListName,
  value: string,
  lookup: ChipLookup,
  text: ChipText,
): string => {
  switch (name) {
    case 'status':
      return (
        lookup.workflow?.statuses.find((status: IssueStatus): boolean => status.id === value)
          ?.name ?? value
      )
    case 'type':
      return (
        lookup.workflow?.types.find((type: IssueType): boolean => type.id === value)?.name ?? value
      )
    case 'priority':
      return text(`priority.${value}`)
    case 'category':
      return text(`category.${value}`)
    case 'assignee':
    case 'reporter':
      if (value === ME_VALUE) {
        return text('list.filters.me')
      }
      if (value === NONE_VALUE) {
        return text('list.filters.unassigned')
      }

      return (
        lookup.people.find((person: UserRef): boolean => person.id === value)?.displayName ??
        text('list.chips.unknownPerson')
      )
    case 'project': {
      const project = lookup.projects.find((candidate: Project): boolean => candidate.id === value)

      return project === undefined ? value : `${project.key} ${project.name}`
    }
    case 'version':
      return value === NONE_VALUE
        ? text('list.chips.noVersion')
        : (lookup.versions.find((version: Version): boolean => version.id === value)?.name ??
            text('list.chips.unknownVersion'))
    case 'sprint':
      return value === NONE_VALUE
        ? text('list.chips.noSprint')
        : (lookup.sprints.find((sprint: SprintChoice): boolean => sprint.id === value)?.name ??
            text('list.chips.unknownSprint'))
    default:
      return value
  }
}

/** Valeur d'un champ personnalisé à afficher : le libellé de l'option quand le champ est à choix. */
const customValueText = (field: FieldDefinition | undefined, value: string): string =>
  field?.options.find((option: FieldOption): boolean => option.id === value)?.label ?? value

/** Pastilles des filtres posés dans l'adresse : une par valeur, chacune avec le changement qui la retire. */
export const buildChips = (
  filters: IssueFilters,
  lookup: ChipLookup,
  text: ChipText,
): FilterChip[] => {
  const chips: FilterChip[] = []

  for (const name of LIST_NAMES) {
    const values: readonly string[] = filters[name] ?? []
    if (name === 'category' && values.length === CATEGORY_COUNT) {
      continue
    }
    for (const value of values) {
      chips.push({
        key: `${name}:${value}`,
        text: text(`list.chips.${name}`, { value: listValueText(name, value, lookup, text) }),
        remove: { [name]: values.filter((other: string): boolean => other !== value) },
      })
    }
  }
  if (filters.parent !== undefined) {
    const epic = lookup.epics.find((candidate: Issue): boolean => candidate.id === filters.parent)
    const value: string =
      filters.parent === NONE_VALUE
        ? text('list.chips.noEpic')
        : epic === undefined
          ? text('list.chips.unknownEpic')
          : `${epic.key} ${epic.title}`
    chips.push({
      key: 'parent',
      text: text('list.chips.parent', { value }),
      remove: { parent: undefined },
    })
  }
  for (const name of ['dueAfter', 'dueBefore', 'updatedBefore'] as const) {
    const date: string | undefined = filters[name]
    if (date !== undefined) {
      chips.push({
        key: name,
        text: text(`list.chips.${name}`, { value: formatShortDate(`${date}T12:00:00`) }),
        remove: { [name]: undefined },
      })
    }
  }
  if (filters.hasPoints !== undefined) {
    chips.push({
      key: 'hasPoints',
      text: text(filters.hasPoints ? 'list.chips.estimated' : 'list.chips.notEstimated'),
      remove: { hasPoints: undefined },
    })
  }
  if (filters.hasSubtasks !== undefined) {
    chips.push({
      key: 'hasSubtasks',
      text: text(filters.hasSubtasks ? 'list.subtasks.has' : 'list.subtasks.hasNot'),
      remove: { hasSubtasks: undefined },
    })
  }
  if (filters.watching === true) {
    chips.push({
      key: 'watching',
      text: text('list.chips.watching'),
      remove: { watching: undefined },
    })
  }
  if (filters.archived !== undefined) {
    chips.push({
      key: 'archived',
      text: text(`list.chips.archived.${filters.archived}`),
      remove: { archived: undefined },
    })
  }
  if (filters.doneBefore !== undefined) {
    chips.push({
      key: 'doneBefore',
      text: text('list.chips.doneBefore', {
        value: formatShortDate(`${filters.doneBefore}T12:00:00`),
      }),
      remove: { doneBefore: undefined },
    })
  }
  if (filters.q !== undefined) {
    chips.push({
      key: 'q',
      text: text('list.chips.q', { value: filters.q }),
      remove: { q: undefined },
    })
  }
  for (const [key, value] of Object.entries(filters.cf ?? {})) {
    const field: FieldDefinition | undefined = lookup.fields.find(
      (candidate: FieldDefinition): boolean => candidate.key === key,
    )
    const { [key]: _removed, ...rest } = filters.cf ?? {}
    chips.push({
      key: `cf:${key}`,
      text: text('list.chips.custom', {
        field: field?.name ?? key,
        value: customValueText(field, value),
      }),
      remove: { cf: rest },
    })
  }

  return chips
}

/** Nombre de filtres que le panneau « Plus de filtres » porte : ceux que la barre légère n'affiche pas. */
export const moreFiltersCount = (filters: IssueFilters, hidden: readonly string[] = []): number => {
  const names: readonly (keyof IssueFilters)[] = [
    'priority',
    'reporter',
    'label',
    'category',
    'parent',
    'dueBefore',
    'dueAfter',
    'updatedBefore',
    'watching',
    'project',
    'sprint',
    'version',
    'hasPoints',
    'hasSubtasks',
    'archived',
    'doneBefore',
  ]
  const own: number = names.filter(
    (name: keyof IssueFilters): boolean => !hidden.includes(name) && filters[name] !== undefined,
  ).length

  return own + Object.keys(filters.cf ?? {}).length
}
