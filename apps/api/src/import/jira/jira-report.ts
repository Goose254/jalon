/*
 * Le rapport de l'import, en texte : des comptes, des clés, des noms de types, de statuts et de champs, et pour les
 * personnes un nom d'affichage et leur état de correspondance. Aucun titre ni contenu de ticket n'y entre.
 */

// -- Imports internes --
import type { Findings } from './findings.js'
import { BACKLOG_ORDER } from './jira-plan.js'
import type { ProjectPlan } from './jira-types.js'
import { HISTORY_DROPPED, HISTORY_KEPT } from './map-history.js'
import type { People } from './people.js'

export type ProjectOutcome = {
  plan: ProjectPlan | null
  key: string
  status: 'ready' | 'blocked' | 'imported' | 'failed'
  /** Pourquoi le projet a échoué, quand c'est le cas. */
  failure: string | null
  unsupported: Record<string, number>
  findings: Findings
  /** Résultat de l'écriture, quand elle a eu lieu. */
  written: string | null
}

const size = (bytes: number): string =>
  bytes === 0
    ? '0 KB'
    : bytes < 1024 * 1024
      ? `${Math.max(1, Math.ceil(bytes / 1024))} KB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MB`

const indent = (lines: readonly string[]): string[] => lines.map((line) => `  ${line}`)

const section = (title: string, lines: readonly string[]): string[] =>
  lines.length === 0 ? [] : [`${title}:`, ...indent(lines)]

const historyLines = (outcome: ProjectOutcome, prefix: string): string[] =>
  outcome.findings
    .entries()
    .filter(([label]) => label.startsWith(prefix))
    .map(([label, n]) => `${label.slice(prefix.length)}: ${n}`)

const projectLines = (outcome: ProjectOutcome): string[] => {
  const { plan } = outcome
  const lines = [`== Project ${outcome.key} ==`, `Status: ${outcome.status}`]
  if (outcome.failure !== null) {
    lines.push(`Failure: ${outcome.failure}`)
  }
  if (plan === null) {
    return lines
  }
  const { counts } = plan
  lines.push(
    ...section(
      'Blocking',
      plan.blockers.map((blocker) => `- ${blocker}`),
    ),
  )
  lines.push(
    `Tickets: ${counts.issues} to import, ${counts.alreadyImported} already imported, ${counts.epics} used as parents`,
    `Comments: ${counts.comments}`,
    `Attachments: ${counts.attachments} (${size(counts.attachmentBytes)}), ${counts.attachmentsSkipped} skipped`,
    `Links: ${counts.links}, ${counts.linksOutside} to tickets outside the selected projects`,
    `History entries: ${counts.history}`,
  )
  lines.push(
    ...section(
      'Issue types',
      plan.types.map(
        (type) =>
          `${type.jiraName} -> ${type.target} (${type.create ? `created${type.isEpic ? ', can have children' : ''}` : `existing, by ${type.rule}`}, ${type.count} tickets)`,
      ),
    ),
    ...section(
      'Statuses',
      plan.statuses.map(
        (status) =>
          `${status.jiraName} -> ${status.target} (${status.create ? `created, ${status.category}` : `existing, by ${status.rule}`}, ${status.count} tickets)`,
      ),
    ),
    ...section(
      'Priorities',
      plan.priorities.map(
        (priority) => `${priority.jira} -> ${priority.jalon} (${priority.count} tickets)`,
      ),
    ),
    ...section(
      'Custom fields',
      plan.fields.map(
        (field) =>
          `${field.name}: ${field.kind === null ? (field.reason === BACKLOG_ORDER ? field.reason : `skipped, ${field.reason ?? ''}`) : field.kind} (${field.used} tickets)`,
      ),
    ),
    ...section(
      'Rich text with no equivalent (kept as plain text)',
      Object.entries(outcome.unsupported)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([type, n]) => `${type}: ${n}`),
    ),
    ...section(
      'History kept as jira:<field> rows, by Jira field',
      historyLines(outcome, HISTORY_KEPT),
    ),
    ...section('History entries dropped, by Jira field', historyLines(outcome, HISTORY_DROPPED)),
    ...section(
      'Notes',
      outcome.findings
        .entries()
        .filter(([label]) => !label.startsWith(HISTORY_KEPT) && !label.startsWith(HISTORY_DROPPED))
        .map(([label, n]) => `${label}: ${n}`),
    ),
  )
  if (outcome.written !== null) {
    lines.push(`Written: ${outcome.written}`)
  }

  return lines
}

export const renderReport = (
  outcomes: readonly ProjectOutcome[],
  people: People,
  apply: boolean,
): string[] => [
  apply
    ? 'Jira import: applying.'
    : 'Jira import: dry run, nothing is written. Add --apply to write.',
  ...outcomes.flatMap((outcome) => ['', ...projectLines(outcome)]),
  '',
  ...section(
    'People seen in Jira',
    people
      .entries()
      .map(
        (person) =>
          `${person.displayName}${person.accountType === 'app' ? ' (app)' : ''}: ${person.state}`,
      ),
  ),
]
