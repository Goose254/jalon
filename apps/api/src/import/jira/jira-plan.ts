/*
 * Le plan d'un projet : ce que l'import ferait, sans rien écrire. Il apparie les types et statuts de Jira à ceux de
 * Jalon, retient les champs personnalisés utilisables, écarte ce qui est déjà importé, et dit ce qui bloque. Le
 * rapport et l'écriture lisent le même plan.
 */

// -- Imports bibliothèques --
import { DOCUMENT_MAX_SIZE } from '@jalon/editor'
import { PROJECT_KEY_PATTERN } from '@jalon/shared'

// -- Imports internes --
import type { Findings } from './findings.js'
import type { FieldClass } from './jira-fields.js'
import { planStatuses, planTypes } from './jira-match.js'
import type { JiraProject } from './jira-schemas.js'
import type {
  ExistingProject,
  ImportIssue,
  PlannedField,
  PlannedIssue,
  PlannedType,
  ProjectPlan,
  TargetStatus,
  TargetType,
} from './jira-types.js'
import { mapPriority } from './priorities.js'
import { ATTACHMENTS_MAX } from '../../attachments/attachment.types.js'
import { ACTIVE_FIELDS_MAX, ACTIVE_OPTIONS_MAX } from '../../fields/fields.types.js'

export const BACKLOG_ORDER = 'used to order the backlog'

/** Les champs personnalisés portés par au moins un ticket, avec leur sort ; les plus utilisés d'abord quand la limite coupe. */
const planFields = (
  issues: readonly ImportIssue[],
  classes: ReadonlyMap<string, FieldClass>,
  activeFields: number,
): PlannedField[] => {
  const used = new Map<string, number>()
  const options = new Map<string, Set<string>>()
  for (const issue of issues) {
    for (const id of issue.otherFields) {
      used.set(id, (used.get(id) ?? 0) + 1)
    }
    for (const [id, value] of Object.entries(issue.custom)) {
      used.set(id, (used.get(id) ?? 0) + 1)
      for (const label of Array.isArray(value) ? value : typeof value === 'string' ? [value] : []) {
        options.set(id, (options.get(id) ?? new Set()).add(label))
      }
    }
  }
  const planned: PlannedField[] = []
  let room = ACTIVE_FIELDS_MAX - activeFields
  for (const [id, count] of [...used.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )) {
    const definition = classes.get(id)
    if (definition === undefined) {
      continue
    }
    const base = {
      jiraId: id,
      name: definition.name,
      used: count,
      options: [...(options.get(id) ?? [])].sort(),
    }
    if (!('kind' in definition)) {
      planned.push({
        ...base,
        kind: null,
        reason:
          definition.skip === 'unsupported'
            ? `kind "${definition.describe}" has no equivalent; values appended to the description`
            : definition.skip === 'internal'
              ? 'Jira internal'
              : definition.skip === 'rank'
                ? BACKLOG_ORDER
                : `${definition.describe} is not imported`,
      })
    } else if (base.options.length > ACTIVE_OPTIONS_MAX) {
      planned.push({
        ...base,
        kind: null,
        reason: `more than ${ACTIVE_OPTIONS_MAX} distinct choices`,
      })
    } else if (room <= 0) {
      planned.push({
        ...base,
        kind: null,
        reason: `the project already has ${ACTIVE_FIELDS_MAX} custom fields`,
      })
    } else {
      room -= 1
      planned.push({ ...base, kind: definition.kind, reason: null })
    }
  }

  return planned
}

/**
 * Garde le lien de parenté seulement quand Jalon l'accepte. Un ticket ordinaire a pour parent un epic, et n'a pas
 * d'enfant lui-même (un seul niveau) ; une sous-tâche a pour parent un ticket du plan (déjà importé ou non) qui n'est ni
 * un epic ni une sous-tâche. Rend le nombre d'epics qui servent de parent.
 */
const checkParents = (
  issues: readonly ImportIssue[],
  every: readonly ImportIssue[],
  types: readonly PlannedType[],
  findings: Findings,
): number => {
  const byKey = new Map(every.map((issue) => [issue.key, issue]))
  const epicTypes = new Set(types.filter((type) => type.isEpic).map((type) => type.jiraName))
  const subtaskTypes = new Set(types.filter((type) => type.isSubtask).map((type) => type.jiraName))
  const isSubtask = (issue: ImportIssue): boolean => subtaskTypes.has(issue.typeName)
  const plain = issues.filter((issue) => !isSubtask(issue))
  const candidates = plain.filter((issue) => {
    const parent = issue.parentKey === null ? undefined : byKey.get(issue.parentKey)

    return parent !== undefined && epicTypes.has(parent.typeName)
  })
  const eligible = new Set(candidates)
  const parents = new Set(candidates.map((issue) => issue.parentKey))
  const kept = new Set<string>()
  for (const issue of issues) {
    if (issue.parentKey === null) {
      continue
    }
    if (isSubtask(issue)) {
      const parent = byKey.get(issue.parentKey)
      if (
        parent === undefined ||
        epicTypes.has(parent.typeName) ||
        subtaskTypes.has(parent.typeName)
      ) {
        issue.parentKey = null
        findings.add(
          'sub-task parent links dropped (the parent is not an ordinary ticket of the project)',
        )
      }
    } else if (eligible.has(issue) && !parents.has(issue.key)) {
      kept.add(issue.parentKey)
    } else {
      issue.parentKey = null
      findings.add(
        'parent links dropped (the parent is not an epic, or the ticket has several levels)',
      )
    }
  }

  return kept.size
}

export type PlanInput = {
  project: JiraProject
  issues: ImportIssue[]
  existing: ExistingProject | null
  /** Cibles du workflow : celles du projet existant, ou les valeurs par défaut d'un projet neuf. */
  targets: { types: TargetType[]; statuses: TargetStatus[] }
  classes: ReadonlyMap<string, FieldClass>
  leadId: string | null
  attachmentMaxBytes: number
  /** Clés des projets de cette exécution : un lien vers un autre projet n'est suivi que s'il en fait partie. */
  selectedKeys: ReadonlySet<string>
  findings: Findings
}

export const planProject = (input: PlanInput): ProjectPlan => {
  const { project, existing, findings } = input
  const blockers: string[] = []
  if (!PROJECT_KEY_PATTERN.test(project.key)) {
    blockers.push(
      `the key ${project.key} is not a valid Jalon project key (2 to 10 capitals and digits)`,
    )
  }
  if (existing !== null && !existing.fromThisSource) {
    blockers.push(
      `the key ${project.key} is already used by a Jalon project that was not imported from this site`,
    )
  }
  const imported = existing?.imported
  const planned: PlannedIssue[] = []
  const seenLinks = new Set<string>()
  const counts = {
    issues: 0,
    alreadyImported: 0,
    comments: 0,
    attachments: 0,
    attachmentBytes: 0,
    attachmentsSkipped: 0,
    links: 0,
    linksOutside: 0,
    epics: 0,
    history: 0,
  }
  for (const issue of input.issues) {
    const existingId = imported?.issue.get(issue.jiraId) ?? null
    if (existingId === null && existing?.numbers.has(issue.number) === true) {
      blockers.push(
        `${issue.key}: the number is already used in Jalon by a ticket that was not imported from this site`,
      )
    }
    issue.comments = issue.comments.filter(
      (comment) => imported?.comment.has(comment.jiraId) !== true,
    )
    const files = issue.attachments.filter((file) => imported?.attachment.has(file.jiraId) !== true)
    issue.attachments = files.filter((file, index) => {
      const skip = file.size > input.attachmentMaxBytes || index >= ATTACHMENTS_MAX
      if (skip) {
        counts.attachmentsSkipped += 1
        findings.add(
          file.size > input.attachmentMaxBytes
            ? 'attachments over the size limit, skipped'
            : 'attachments beyond the limit per ticket, skipped',
        )
      }

      return !skip
    })
    counts.attachments += issue.attachments.length
    counts.attachmentBytes += issue.attachments.reduce((sum, file) => sum + file.size, 0)
    counts.comments += issue.comments.length
    issue.links = issue.links.filter((link) => {
      const fresh = !seenLinks.has(link.jiraId) && imported?.link.has(link.jiraId) !== true
      seenLinks.add(link.jiraId)
      const inside = [link.sourceKey, link.targetKey].every((key) =>
        input.selectedKeys.has(key.slice(0, key.lastIndexOf('-'))),
      )
      counts.linksOutside += fresh && !inside ? 1 : 0
      counts.links += fresh && inside ? 1 : 0

      return fresh && inside
    })
    if (existingId === null) {
      counts.issues += 1
      counts.history += issue.changes.length + 1
    } else {
      counts.alreadyImported += 1
    }
    planned.push({ issue, existingId })
  }
  const fresh = planned.filter((entry) => entry.existingId === null).map((entry) => entry.issue)
  const types = planTypes(input.issues, input.targets.types)
  counts.epics = checkParents(
    fresh,
    planned.map((entry) => entry.issue),
    types,
    findings,
  )
  const earlier = planned.filter((entry) => entry.existingId !== null && entry.issue.subtask)
  if (earlier.length > 0) {
    findings.add(
      'sub-tasks already imported keep the type and the parent they were given then',
      earlier.length,
    )
  }
  const priorities = new Map<string, { jalon: string; count: number }>()
  for (const issue of fresh) {
    const name = issue.priorityName ?? '(none)'
    priorities.set(name, {
      jalon: mapPriority(issue.priorityName).priority,
      count: (priorities.get(name)?.count ?? 0) + 1,
    })
  }

  return {
    jiraId: project.id,
    key: project.key,
    name: project.name,
    description: (project.description ?? '').slice(0, DOCUMENT_MAX_SIZE),
    leadId: input.leadId,
    existing,
    blockers,
    types,
    statuses: planStatuses(input.issues, input.targets.statuses),
    priorities: [...priorities.entries()]
      .map(([jira, value]) => ({ jira, ...value }))
      .sort((a, b) => a.jira.localeCompare(b.jira)),
    fields: planFields(fresh, input.classes, existing?.activeFields ?? 0),
    issues: planned,
    counts,
  }
}
