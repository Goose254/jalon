// -- Imports internes --
import type {
  DroppedValue,
  MovePlan,
  MoveTarget,
  MovedTicket,
  StatusMapping,
  TypeMapping,
} from './move.types.js'
import { applies } from '../../fields/custom-values.js'
import type { CustomFieldView, StoredCustom, StoredValue } from '../../fields/fields.types.js'
import type { IssueView } from '../../issues/issue.types.js'

type TypeRef = IssueView['type']

const normal = (name: string): string => name.trim().toLowerCase()

const kindOf = (type: { isEpic: boolean; isSubtask: boolean }): string =>
  type.isEpic ? 'epic' : type.isSubtask ? 'subtask' : 'plain'

const mapTypes = (
  used: readonly TypeRef[],
  target: MoveTarget,
  choice: Record<string, string>,
): TypeMapping[] =>
  used.map((from) => {
    const candidates = target.types.filter((type) => kindOf(type) === kindOf(from))
    const chosen = candidates.find((type) => type.id === choice[from.id])
    const named = candidates.find((type) => normal(type.name) === normal(from.name))
    const to = chosen ?? named ?? null

    return {
      from: { id: from.id, name: from.name, isEpic: from.isEpic, isSubtask: from.isSubtask },
      to: to === null ? null : { id: to.id, name: to.name },
      auto: chosen === undefined && named !== undefined,
      candidates: candidates.map((type) => ({ id: type.id, name: type.name })),
    }
  })

const mapStatuses = (
  used: readonly IssueView['status'][],
  target: MoveTarget,
  choice: Record<string, string>,
): StatusMapping[] =>
  used.map((from) => {
    const chosen = target.statuses.find((status) => status.id === choice[from.id])
    const named = target.statuses.find((status) => normal(status.name) === normal(from.name))
    const to = chosen ?? named ?? null

    return {
      from: { id: from.id, name: from.name, category: from.category },
      to: to === null ? null : { id: to.id, name: to.name },
      auto: chosen === undefined && named !== undefined,
      candidates: target.statuses,
    }
  })

const label = (value: unknown): string => {
  if (Array.isArray(value)) {
    return value.map(label).join(', ')
  }
  if (typeof value === 'object' && value !== null && 'label' in value) {
    return String((value as { label: unknown }).label)
  }

  return String(value)
}

/** Le choix d'une liste de libellés du champ de destination : l'identifiant de l'option qui porte le même libellé. */
const optionIdOf = (field: CustomFieldView, text: unknown): string | null =>
  field.options.find((option) => !option.archived && normal(option.label) === normal(String(text)))
    ?.id ?? null

/**
 * Les valeurs de champs personnalisés du ticket telles que le projet de destination les range : un champ se retrouve
 * par sa clé et son genre, un choix par son libellé ; le reste est abandonné et listé.
 */
const carryCustom = (
  issue: IssueView,
  sourceFields: readonly CustomFieldView[],
  targetFields: readonly CustomFieldView[],
  typeTo: string | null,
): { stored: StoredCustom; dropped: DroppedValue[] } => {
  const stored: StoredCustom = {}
  const dropped: DroppedValue[] = []
  for (const [key, value] of Object.entries(issue.custom)) {
    const source = sourceFields.find((field) => field.key === key)
    if (source === undefined) {
      continue
    }
    const field = targetFields.find(
      (candidate) => candidate.key === key && candidate.kind === source.kind,
    )
    if (field === undefined || typeTo === null || !applies(field, typeTo)) {
      dropped.push({ key, name: source.name, value: label(value) })
      continue
    }
    if (source.kind === 'select') {
      const id = optionIdOf(field, label(value))
      if (id === null) {
        dropped.push({ key, name: source.name, value: label(value) })
      } else {
        stored[key] = id
      }
    } else if (source.kind === 'multi_select') {
      const labels = Array.isArray(value) ? value.map(label) : []
      const ids = labels.map((text) => optionIdOf(field, text))
      const lost = labels.filter((_, index) => ids[index] === null)
      if (lost.length > 0) {
        dropped.push({ key, name: source.name, value: lost.join(', ') })
      }
      const kept = ids.filter((id): id is string => id !== null)
      if (kept.length > 0) {
        stored[key] = kept
      }
    } else {
      stored[key] = value as StoredValue
    }
  }

  return { stored, dropped }
}

/**
 * La correspondance d'un déplacement : le ticket et ses sous-tâches (`tickets`, le ticket en premier) vers le projet
 * `target`. Un type ou un statut se retrouve par son nom, ou par le choix de la personne (`typeMap`, `statusMap`) ;
 * sans l'un ni l'autre il reste sans correspondance. Fonction pure : l'aperçu et l'écriture la partagent.
 */
export const planMove = (input: {
  tickets: readonly IssueView[]
  sourceFields: readonly CustomFieldView[]
  targetFields: readonly CustomFieldView[]
  target: MoveTarget
  typeMap: Record<string, string>
  statusMap: Record<string, string>
  detachedChildren: number
}): MovePlan => {
  const { tickets, target } = input
  const usedTypes = [...new Map(tickets.map((issue) => [issue.type.id, issue.type])).values()]
  const usedStatuses = [
    ...new Map(tickets.map((issue) => [issue.status.id, issue.status])).values(),
  ]
  const types = mapTypes(usedTypes, target, input.typeMap)
  const statuses = mapStatuses(usedStatuses, target, input.statusMap)
  const main = tickets[0] as IssueView
  const moved = tickets.map((issue, index): MovedTicket => {
    const typeTo = types.find((mapping) => mapping.from.id === issue.type.id)?.to?.id ?? null
    const carried = carryCustom(issue, input.sourceFields, input.targetFields, typeTo)

    return {
      id: issue.id,
      key: issue.key,
      title: issue.title,
      kind: index === 0 ? 'ticket' : 'subtask',
      typeTo,
      statusTo: statuses.find((mapping) => mapping.from.id === issue.status.id)?.to?.id ?? null,
      ...carried,
      missingRequired:
        typeTo === null
          ? []
          : input.targetFields
              .filter(
                (field) =>
                  field.required &&
                  applies(field, typeTo) &&
                  carried.stored[field.key] === undefined,
              )
              .map((field) => field.key),
    }
  })

  return {
    target: target.project,
    types,
    statuses,
    tickets: moved,
    cleared: {
      sprint: main.sprint?.name ?? null,
      fixVersion: main.fixVersion?.name ?? null,
      epic: main.parent === null || main.type.isSubtask ? null : main.parent.key,
      detachedChildren: input.detachedChildren,
    },
    unmapped:
      types.some((mapping) => mapping.to === null) ||
      statuses.some((mapping) => mapping.to === null),
  }
}
