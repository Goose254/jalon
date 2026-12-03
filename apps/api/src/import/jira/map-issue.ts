/*
 * Un ticket Jira (avec ses commentaires, son journal et ses observateurs) vers la forme intermédiaire de l'import :
 * personnes résolues, descriptions converties, valeurs de champs mises au format de Jalon. Rien n'est écrit ici.
 */

// -- Imports bibliothèques --
import type { BlockNode, Document, ParagraphNode } from '@jalon/editor'
import {
  ISSUE_LABELS_MAX,
  ISSUE_LABEL_MAX_LENGTH,
  ISSUE_TITLE_MAX,
  parseIssueKey,
} from '@jalon/shared'
import type { IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import { adfBlocks, buildDocument } from './adf/adf-to-document.js'
import type { AdfContext } from './adf/adf-to-document.js'
import type { Tally } from './adf/adf-types.js'
import type { Findings } from './findings.js'
import { parseJiraDate } from './jira-dates.js'
import { JiraShapeError } from './jira-errors.js'
import { firstSpellings, readableValue, toCustomValue } from './jira-fields.js'
import type { FieldClass } from './jira-fields.js'
import { issueFieldsSchema } from './jira-schemas.js'
import type {
  JiraComment,
  JiraHistory,
  JiraIssue,
  JiraIssueFields,
  JiraPerson,
} from './jira-schemas.js'
import type { CustomValue, ImportComment, ImportIssue, ImportLink } from './jira-types.js'
import { mapHistory } from './map-history.js'
import type { HistoryDrop } from './map-history.js'
import type { People } from './people.js'
import { mapPriority } from './priorities.js'

export type MapEnv = {
  projectKey: string
  context: AdfContext
  people: People
  fields: ReadonlyMap<string, FieldClass>
  /** Champs personnalisés dont l'historique est écarté (internes, rang). */
  historyDrop: HistoryDrop
  findings: Findings
  /** Nœuds ADF sans équivalent, comptés pour tout le projet. */
  unsupported: Tally
}

const CATEGORIES: Record<string, IssueStatusCategory> = {
  new: 'todo',
  indeterminate: 'in_progress',
  done: 'done',
}

const FIELD_ENDPOINT = 'GET /rest/api/3/search/jql'
const FIELDS_SECTION = 'Champs Jira'

const paragraph = (text: string): ParagraphNode => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
})

/** La ligne d'attribution d'un contenu dont l'auteur n'est pas relié à un utilisateur de Jalon. */
const attribution = (displayName: string | null): BlockNode =>
  paragraph(
    `Importé de Jira, auteur : ${displayName === null || displayName === '' ? 'inconnu' : displayName}`,
  )

/** Les blocs d'un contenu ADF, entre une attribution éventuelle et une suite ; `null` quand il ne reste rien. */
const compose = (
  adf: unknown,
  env: MapEnv,
  before: BlockNode[],
  after: BlockNode[],
): Document | null => {
  const blocks = [...before, ...adfBlocks(adf, env.context, env.unsupported), ...after]
  if (blocks.every((block) => block.type === 'paragraph' && block.content === undefined)) {
    return null
  }
  const { document, truncated } = buildDocument(blocks)
  if (truncated) {
    env.findings.add('texts shortened to fit the size limit')
  }

  return document
}

const mapComment = (raw: JiraComment, env: MapEnv): ImportComment | null => {
  const createdAt = parseJiraDate(raw.created)
  if (createdAt === null) {
    env.findings.add('comments with an unreadable date, skipped')

    return null
  }
  const authorId = env.people.see(raw.author)
  const lead = authorId === null ? [attribution(raw.author?.displayName ?? null)] : []
  const body = compose(raw.body, env, lead, [])
  if (body === null) {
    env.findings.add('empty comments, skipped')

    return null
  }
  if (raw.visibility !== null && raw.visibility !== undefined) {
    env.findings.add(
      'comments restricted to a role or group in Jira, imported visible to all members',
    )
  }
  const updatedAt = parseJiraDate(raw.updated)

  return {
    jiraId: raw.id,
    authorId,
    body,
    createdAt,
    editedAt: updatedAt !== null && updatedAt.getTime() > createdAt.getTime() ? updatedAt : null,
  }
}

const LINK_TYPES: Record<string, ImportLink['type']> = {
  blocks: 'blocks',
  relates: 'relates',
  'relates to': 'relates',
  duplicate: 'duplicates',
  duplicates: 'duplicates',
}

/** Les liens vus de ce ticket : un lien sortant va de lui vers l'autre ticket, un lien entrant va de l'autre vers lui. */
const mapLinks = (
  key: string,
  links: NonNullable<JiraIssueFields['issuelinks']>,
  env: MapEnv,
): ImportLink[] =>
  links.flatMap((link) => {
    const mapped = LINK_TYPES[link.type.name.trim().toLowerCase()]
    if (mapped === undefined) {
      env.findings.add(`link type "${link.type.name}" imported as relates`)
    }
    const type = mapped ?? 'relates'
    if (link.outwardIssue !== null && link.outwardIssue !== undefined) {
      return [{ jiraId: link.id, type, sourceKey: key, targetKey: link.outwardIssue.key }]
    }
    if (link.inwardIssue !== null && link.inwardIssue !== undefined) {
      return [{ jiraId: link.id, type, sourceKey: link.inwardIssue.key, targetKey: key }]
    }

    return []
  })

/** Les valeurs des champs reconnus, et pour les autres le texte à ajouter à la description. */
const mapCustom = (
  fields: Record<string, unknown>,
  env: MapEnv,
): {
  custom: Record<string, CustomValue>
  other: string[]
  epicKey: string | null
  rank: string | null
  extras: [string, string][]
} => {
  const custom: Record<string, CustomValue> = {}
  const other: string[] = []
  const extras: [string, string][] = []
  let epicKey: string | null = null
  let rank: string | null = null
  for (const [id, definition] of env.fields) {
    const raw = fields[id]
    if (raw === null || raw === undefined) {
      continue
    }
    if ('kind' in definition) {
      const value = toCustomValue(definition.kind, raw, env.context)
      if (value === null) {
        env.findings.add(
          `values of "${definition.name}" not usable as a ${definition.kind}, dropped`,
        )
      } else {
        custom[id] = value
      }
    } else if (definition.skip === 'epic link') {
      epicKey = typeof raw === 'string' ? raw : null
    } else if (definition.skip === 'unsupported') {
      const text = readableValue(raw, env.context).slice(0, 500)
      if (text !== '') {
        extras.push([definition.name, text])
        other.push(id)
      }
    } else {
      // Rang (il ordonne le backlog) ou champ interne de Jira : compté pour le rapport, jamais écrit.
      rank = definition.skip === 'rank' && typeof raw === 'string' ? raw : rank
      other.push(id)
    }
  }

  return { custom, other, epicKey, rank, extras }
}

/** La section « Champs Jira » : un titre et une liste « nom : valeur ». */
const extrasBlocks = (extras: [string, string][]): BlockNode[] =>
  extras.length === 0
    ? []
    : [
        { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: FIELDS_SECTION }] },
        {
          type: 'bulletList',
          content: extras.map(([name, text]) => ({
            type: 'listItem',
            content: [paragraph(`${name} : ${text}`)],
          })),
        },
      ]

const mapLabels = (names: readonly string[], env: MapEnv): string[] => {
  const unique = firstSpellings(
    names.map((name) => name.trim().slice(0, ISSUE_LABEL_MAX_LENGTH)).filter((name) => name !== ''),
  )
  if (unique.length > ISSUE_LABELS_MAX) {
    env.findings.add(
      'labels beyond the limit of 20 per ticket, dropped',
      unique.length - ISSUE_LABELS_MAX,
    )
  }

  return unique.slice(0, ISSUE_LABELS_MAX)
}

/** Un ticket Jira vers un ticket à importer ; une réponse sans un champ indispensable est une erreur de forme. */
export const mapIssue = (
  raw: JiraIssue,
  extra: { comments: JiraComment[]; history: JiraHistory[]; watchers: JiraPerson[] },
  env: MapEnv,
): ImportIssue => {
  const parsed = issueFieldsSchema.safeParse(raw.fields)
  const parsedKey = parseIssueKey(raw.key)
  if (!parsed.success || parsedKey === null || parsedKey.projectKey !== env.projectKey) {
    const path = parsed.success ? 'key' : (parsed.error.issues[0]?.path.join('.') ?? 'fields')

    throw new JiraShapeError(FIELD_ENDPOINT, `issue ${raw.key} has an unexpected ${path}`)
  }
  const fields = parsed.data
  const createdAt = parseJiraDate(fields.created)
  if (createdAt === null) {
    throw new JiraShapeError(FIELD_ENDPOINT, `issue ${raw.key} has an unexpected created`)
  }
  const reporter = env.people.see(fields.reporter)
  const { custom, other, epicKey, rank, extras } = mapCustom(raw.fields, env)
  const lead =
    fields.reporter !== null && fields.reporter !== undefined && reporter === null
      ? [attribution(fields.reporter.displayName)]
      : []
  const title = fields.summary.trim() === '' ? raw.key : fields.summary.trim()
  if (title.length > ISSUE_TITLE_MAX) {
    env.findings.add(`titles shortened to ${ISSUE_TITLE_MAX} characters`)
  }
  const priority = mapPriority(fields.priority?.name ?? null)
  if (!priority.known) {
    env.findings.add(`priority "${fields.priority?.name ?? ''}" imported as medium`)
  }

  return {
    jiraId: raw.id,
    key: raw.key,
    number: parsedKey.number,
    title: title.slice(0, ISSUE_TITLE_MAX),
    description: compose(fields.description, env, lead, extrasBlocks(extras)),
    typeName: fields.issuetype.name,
    parentCapable: (fields.issuetype.hierarchyLevel ?? 0) >= 1,
    subtask: fields.issuetype.subtask === true || (fields.issuetype.hierarchyLevel ?? 0) < 0,
    statusName: fields.status.name,
    statusCategory: CATEGORIES[fields.status.statusCategory?.key ?? ''] ?? 'todo',
    priorityName: fields.priority?.name ?? null,
    reporterId: reporter,
    assigneeId: env.people.see(fields.assignee),
    createdAt,
    updatedAt: parseJiraDate(fields.updated) ?? createdAt,
    dueDate: /^\d{4}-\d{2}-\d{2}/.exec(fields.duedate ?? '')?.[0] ?? null,
    labels: mapLabels(fields.labels ?? [], env),
    parentKey: fields.parent?.key ?? epicKey,
    custom,
    otherFields: other,
    rank,
    comments: extra.comments.flatMap((comment) => mapComment(comment, env) ?? []),
    changes: mapHistory(extra.history, env.people, env.findings, env.historyDrop),
    attachments: (fields.attachment ?? []).flatMap((file) => {
      const created = parseJiraDate(file.created)

      return created === null
        ? []
        : [
            {
              jiraId: file.id,
              fileName: file.filename,
              size: file.size,
              createdAt: created,
              uploaderId: env.people.see(file.author),
              contentUrl: file.content,
            },
          ]
    }),
    links: mapLinks(raw.key, fields.issuelinks ?? [], env),
    watcherIds: [...new Set(extra.watchers.flatMap((person) => env.people.see(person) ?? []))],
  }
}
