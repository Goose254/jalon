/*
 * Le rapport de l'import Confluence, en texte : des comptes, des clés d'espace, des identifiants de page, des noms de
 * macros et, pour les personnes, un nom d'affichage et leur état de correspondance. Aucun titre de page ni contenu n'y
 * entre : une page restreinte se désigne par son identifiant Confluence.
 */

// -- Imports internes --
import type { SkippedSpaces, SpaceOutcome, SpaceTarget } from './confluence-types.js'
import type { People } from '../jira/people.js'

export type ReportOptions = {
  apply: boolean
  includeRestricted: boolean
  overwriteEdited: boolean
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

const where = (target: Exclude<SpaceTarget, { kind: 'skip' }>): string =>
  target.kind === 'project'
    ? `knowledge base of project ${target.projectKey}`
    : `standalone space ${target.key}`

const spaceLines = (outcome: SpaceOutcome, options: ReportOptions): string[] => {
  const { plan } = outcome
  const lines = [
    `== Space ${plan.space.key} -> ${where(plan.target)} ==`,
    `Status: ${outcome.status}`,
  ]
  if (outcome.failure !== null) {
    lines.push(`Failure: ${outcome.failure}`)
  }
  lines.push(
    ...section(
      'Blocking',
      plan.blockers.map((blocker) => `- ${blocker}`),
    ),
  )
  if (plan.blockers.length > 0) {
    return lines
  }
  const pages = plan.pages.filter((page) => page.kind === 'page')
  const folders = plan.pages.filter((page) => page.kind === 'folder')
  const by = (action: string): number => pages.filter((page) => page.action === action).length
  const files = pages.flatMap((page) => page.attachments)
  lines.push(
    `Pages: ${plan.counts.pagesRead} read, ${pages.length} kept, depth ${plan.maxDepth + 1}`,
    `Pages to create: ${by('create')}, to update: ${by('update')}, unchanged: ${by('unchanged')}`,
    `Folders: ${plan.counts.foldersRead} read, ${folders.length} kept, to create: ${folders.filter((folder) => folder.action === 'create').length}, unchanged: ${folders.filter((folder) => folder.action === 'unchanged').length}`,
    `Attachments: ${files.filter((file) => !file.imported).length} to import (${size(plan.counts.attachmentBytes)}), ${files.filter((file) => file.imported).length} already imported`,
  )
  if (plan.edited.length > 0) {
    lines.push(
      ...section(
        options.overwriteEdited
          ? 'Pages edited in Jalon since the import, overwritten (Confluence ids)'
          : 'Pages edited in Jalon since the import, left alone (Confluence ids)',
        [plan.edited.join(', ')],
      ),
    )
  }
  for (const [kind, noun] of [
    ['page', 'pages'],
    ['folder', 'folders'],
  ] as const) {
    const restricted = plan.restricted.filter((entry) => entry.kind === kind)
    if (restricted.length > 0) {
      const mapped = restricted.filter((entry) => entry.mapped).length
      lines.push(
        `Restricted ${noun}: ${restricted.length} (${mapped} with every restricted person mapped, ${restricted.length - mapped} not), ${options.includeRestricted ? 'imported, restrictions NOT applied' : 'not imported'}`,
      )
      if (options.includeRestricted) {
        lines.push(
          ...section(`Restricted ${noun} imported (Confluence ids)`, [
            restricted.map((entry) => entry.id).join(', '),
          ]),
        )
      }
    }
  }
  lines.push(
    ...section(
      'Macros and elements with no equivalent (kept as plain text)',
      Object.entries(plan.unsupported)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, n]) => `${name}: ${n}`),
    ),
    ...section(
      'Notes',
      plan.findings.entries().map(([label, n]) => `${label}: ${n}`),
    ),
  )
  if (outcome.written !== null) {
    lines.push(`Written: ${outcome.written}`)
  }

  return lines
}

const skippedLines = (skipped: SkippedSpaces): string[] => [
  ...section(
    'Spaces not imported',
    [
      skipped.personal > 0 ? `personal spaces (never imported): ${skipped.personal}` : '',
      skipped.system > 0 ? `system and sample spaces: ${skipped.system}` : '',
      skipped.archived > 0 ? `archived (add --include-archived): ${skipped.archived}` : '',
      skipped.outsideSelection > 0 ? `outside --spaces: ${skipped.outsideSelection}` : '',
      skipped.skippedByMapping.length > 0
        ? `set to null in the mapping file: ${skipped.skippedByMapping.join(', ')}`
        : '',
      skipped.unmapped.length > 0
        ? `not in the mapping file (nothing is imported that it does not name): ${skipped.unmapped.join(', ')}`
        : '',
    ].filter((line) => line !== ''),
  ),
]

export const renderReport = (
  outcomes: readonly SpaceOutcome[],
  skipped: SkippedSpaces,
  people: People,
  options: ReportOptions,
): string[] => [
  options.apply
    ? 'Confluence import: applying.'
    : 'Confluence import: dry run, nothing is written. Add --apply to write.',
  ...outcomes.flatMap((outcome) => ['', ...spaceLines(outcome, options)]),
  '',
  ...skippedLines(skipped),
  ...section(
    'People seen in Confluence',
    people.entries().map((person) => `${person.displayName || person.accountId}: ${person.state}`),
  ),
  ...(options.apply
    ? [
        '',
        'The importer grants nobody anything. A standalone space it created has no member: an instance administrator opens the space list in the administration and self-grants, then adds the members.',
      ]
    : []),
]
