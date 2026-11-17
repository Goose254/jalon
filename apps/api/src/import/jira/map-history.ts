// -- Imports bibliothèques --
import type { BlockNode, InlineNode } from '@jalon/editor'

// -- Imports internes --
import { buildDocument } from './adf/adf-fit.js'
import type { Findings } from './findings.js'
import { parseJiraDate } from './jira-dates.js'
import type { JiraHistory } from './jira-schemas.js'
import type { ChangeDraft } from './jira-types.js'
import type { People } from './people.js'
import { mapPriority } from './priorities.js'

const VALUE_MAX = 1000

const clean = (value: string | null | undefined): string | null =>
  value === null || value === undefined || value === '' ? null : value.slice(0, VALUE_MAX)

const named = (value: string | null | undefined): { name: string } | null => {
  const name = clean(value)

  return name === null ? null : { name }
}

const day = (value: string | null | undefined): string | null => {
  const match = /^\d{4}-\d{2}-\d{2}/.exec(value ?? '')

  return match === null ? null : match[0]
}

/** Préfixes des constats d'historique : le rapport les range en deux sections, par nom de champ Jira. */
export const HISTORY_KEPT = 'history kept as jira: rows, field '
export const HISTORY_DROPPED = 'history dropped (internal, rank, resolution or comment), field '

/** Champs dont l'historique est écarté : le rang et les champs internes (résolus sur le site), et des noms connus en repli. */
export type HistoryDrop = { ids: ReadonlySet<string>; names: ReadonlySet<string> }

const NO_DROP: HistoryDrop = { ids: new Set(), names: new Set() }

const FALLBACK_DROPPED = new Set([
  'rank',
  'epic color',
  'epic colour',
  'issue color',
  'issue colour',
  'resolution',
  'comment',
])

type Item = JiraHistory['items'][number]

const TEXT_DOC_MAX = 20_000

/** Un texte brut en document : un paragraphe par bloc séparé d'une ligne vide, borné ; `null` pour un texte vide. */
const textDocument = (value: string | null | undefined): unknown => {
  const text = (value ?? '').trim().slice(0, TEXT_DOC_MAX)
  if (text === '') {
    return null
  }
  const blocks = text.split(/\n\s*\n/).map((chunk): BlockNode => {
    const content = chunk
      .split('\n')
      .flatMap((line, index): InlineNode[] => [
        ...(index === 0 ? [] : [{ type: 'hardBreak' } as InlineNode]),
        ...(line === '' ? [] : [{ type: 'text', text: line } as InlineNode]),
      ])

    return content.length === 0 ? { type: 'paragraph' } : { type: 'paragraph', content }
  })

  return buildDocument(blocks).document
}

/** Le compte d'une ligne de changement d'assigné : l'identifiant vient de `from` ou `to`, le nom de la forme texte. */
const assignee = (
  people: People,
  id: string | null | undefined,
  name: string | null | undefined,
): unknown => {
  const display = clean(name)
  if (id === null || id === undefined || id === '') {
    return display === null ? null : { id: null, name: display }
  }
  people.seenName(id, display ?? '')

  return { id: people.userId(id), name: display ?? '' }
}

const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/

/** Le sens d'un lien d'après le texte du journal (« This issue blocks ABC-1 ») ; `relates` à défaut. */
const relationOf = (text: string): string => {
  const lower = text.toLowerCase()
  if (lower.includes('is blocked by')) return 'blocked_by'
  if (lower.includes('blocks')) return 'blocks'
  if (lower.includes('is duplicated by')) return 'duplicated_by'
  if (lower.includes('duplicate')) return 'duplicates'

  return 'relates'
}

/** Pièce jointe ou lien du journal : l'événement natif quand le nom ou la clé de l'autre ticket est connu, sinon `null`. */
const attachmentValue = (
  id: string | null | undefined,
  name: string | null | undefined,
): unknown => {
  const label = clean(name)

  return label === null ? null : { id: null, name: label, jiraId: id ?? null }
}

const parentValue = (id: string | null | undefined, name: string | null | undefined): unknown => {
  const label = clean(name) ?? clean(id)

  return label === null ? null : { name: label, jiraId: id ?? null }
}

/** Un changement du journal de Jira vers la ligne d'historique de Jalon : les champs connus gardent leur nom, les autres sont préfixés `jira:`. */
const toDraft = (
  item: Item,
  base: Pick<ChangeDraft, 'at' | 'actorId'>,
  people: People,
  findings: Findings,
): ChangeDraft => {
  const keys = [item.field.toLowerCase(), (item.fieldId ?? '').toLowerCase()]
  const is = (...names: string[]): boolean => names.some((name) => keys.includes(name))
  const draft = (name: string, before: unknown, after: unknown): ChangeDraft => ({
    ...base,
    field: name,
    before,
    after,
  })
  if (is('status')) {
    return draft('status', named(item.fromString), named(item.toString))
  }
  if (is('issuetype')) {
    return draft('type', named(item.fromString), named(item.toString))
  }
  if (is('summary')) {
    return draft('title', clean(item.fromString), clean(item.toString))
  }
  if (is('description')) {
    return draft('description', textDocument(item.fromString), textDocument(item.toString))
  }
  if (is('priority')) {
    const priority = (name: string | null | undefined): string | null =>
      clean(name) === null ? null : mapPriority(name ?? null).priority

    return draft('priority', priority(item.fromString), priority(item.toString))
  }
  if (is('assignee')) {
    return draft(
      'assignee',
      assignee(people, item.from, item.fromString),
      assignee(people, item.to, item.toString),
    )
  }
  if (is('duedate')) {
    return draft('dueDate', day(item.fromString ?? item.from), day(item.toString ?? item.to))
  }
  if (is('labels')) {
    const labels = (value: string | null | undefined): string[] =>
      (value ?? '').split(/\s+/).filter((label) => label !== '')

    return draft('labels', labels(item.fromString), labels(item.toString))
  }
  if (is('parent', 'epic link', 'issueparentassociation')) {
    return draft(
      'parent',
      parentValue(item.from, item.fromString),
      parentValue(item.to, item.toString),
    )
  }
  if (is('attachment') && (clean(item.fromString) ?? clean(item.toString)) !== null) {
    return draft(
      'attachment',
      attachmentValue(item.from, item.fromString),
      attachmentValue(item.to, item.toString),
    )
  }
  const other = clean(item.to) ?? clean(item.from)
  if (is('link') && other !== null && ISSUE_KEY.test(other)) {
    const link = (key: string | null | undefined, text: string | null | undefined): unknown =>
      clean(key) === null ? null : { id: null, name: key, relation: relationOf(text ?? '') }

    return draft('link', link(item.from, item.fromString), link(item.to, item.toString))
  }
  findings.add(`${HISTORY_KEPT}${item.field}`)

  return draft(
    `jira:${item.field}`,
    clean(item.fromString ?? item.from),
    clean(item.toString ?? item.to),
  )
}

/** Les lignes d'historique d'un ticket, dans l'ordre du journal ; un changement de plusieurs champs donne une ligne par champ. */
export const mapHistory = (
  histories: readonly JiraHistory[],
  people: People,
  findings: Findings,
  drop: HistoryDrop = NO_DROP,
): ChangeDraft[] =>
  histories.flatMap((history) => {
    const at = parseJiraDate(history.created)
    if (at === null) {
      findings.add('history entries with an unreadable date, skipped')

      return []
    }
    const base = { at, actorId: people.see(history.author) }

    return history.items.flatMap((item) => {
      const name = item.field.toLowerCase()
      if (
        drop.ids.has(item.fieldId ?? '') ||
        drop.names.has(name) ||
        FALLBACK_DROPPED.has(name) ||
        FALLBACK_DROPPED.has((item.fieldId ?? '').toLowerCase())
      ) {
        findings.add(`${HISTORY_DROPPED}${item.field}`)

        return []
      }

      return [toDraft(item, base, people, findings)]
    })
  })
