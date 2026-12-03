/*
 * Appariement des types et statuts de Jira à ceux de Jalon : nom exact (casse et accents ignorés), puis nom
 * normalisé (sans marque d'accord entre parenthèses), puis alias ; sinon le type ou statut est créé.
 */

// -- Imports internes --
import type {
  ImportIssue,
  MatchRule,
  PlannedStatus,
  PlannedType,
  TargetStatus,
  TargetType,
} from './jira-types.js'

const NAME_MAX = 60

const TYPE_ALIASES: Record<string, string> = {
  task: 'tache',
  'sub-task': 'sous-tache',
  subtask: 'sous-tache',
}
const STATUS_ALIASES: Record<string, string> = {
  'to do': 'a faire',
  'in progress': 'en cours',
  done: 'termine',
  'termine(e)': 'termine',
  fini: 'termine',
  fait: 'termine',
}

const normalise = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

/** Sans la marque d'accord entre parenthèses d'un nom français : `termine(e)`, `termine(es)`, `termine(e)s`. */
const withoutInclusiveSuffix = (name: string): string => name.replace(/\s*(\([a-z]{1,2}\))+s?$/, '')

/** Cherche la cible : nom exact (casse et accents ignorés), puis nom normalisé, puis alias ; jamais une création ici. */
const find = <T extends { name: string }>(
  name: string,
  targets: readonly T[],
  aliases: Record<string, string>,
): { target: T; rule: MatchRule } | undefined => {
  const wanted = normalise(name)
  const exact = targets.find((target) => normalise(target.name) === wanted)
  if (exact !== undefined) {
    return { target: exact, rule: 'exact name' }
  }
  const trimmed = withoutInclusiveSuffix(wanted)
  const loose = targets.find((target) => withoutInclusiveSuffix(normalise(target.name)) === trimmed)
  if (loose !== undefined) {
    return { target: loose, rule: 'normalised name' }
  }
  const alias = aliases[wanted] ?? aliases[trimmed]
  const byAlias =
    alias === undefined ? undefined : targets.find((target) => normalise(target.name) === alias)

  return byAlias === undefined ? undefined : { target: byAlias, rule: 'alias' }
}

export const planTypes = (
  issues: readonly ImportIssue[],
  targets: readonly TargetType[],
): PlannedType[] => {
  const byName = new Map<string, ImportIssue[]>()
  for (const issue of issues) {
    byName.set(issue.typeName, [...(byName.get(issue.typeName) ?? []), issue])
  }

  return [...byName.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([jiraName, group]) => {
      const match = find(jiraName, targets, TYPE_ALIASES)

      return {
        jiraName,
        target: match?.target.name ?? jiraName.trim().slice(0, NAME_MAX),
        create: match === undefined,
        rule: match?.rule ?? null,
        isEpic: match?.target.isEpic ?? group.some((issue) => issue.parentCapable),
        isSubtask: match?.target.isSubtask ?? group.every((issue) => issue.subtask),
        count: group.length,
      }
    })
}

export const planStatuses = (
  issues: readonly ImportIssue[],
  targets: readonly TargetStatus[],
): PlannedStatus[] => {
  const byName = new Map<string, ImportIssue[]>()
  for (const issue of issues) {
    byName.set(issue.statusName, [...(byName.get(issue.statusName) ?? []), issue])
  }

  return [...byName.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([jiraName, group]) => {
      const match = find(jiraName, targets, STATUS_ALIASES)

      return {
        jiraName,
        target: match?.target.name ?? jiraName.trim().slice(0, NAME_MAX),
        create: match === undefined,
        rule: match?.rule ?? null,
        category: match?.target.category ?? group[0]?.statusCategory ?? 'todo',
        count: group.length,
      }
    })
}
