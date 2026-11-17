/*
 * Les champs personnalisés de Jira : lesquels deviennent un champ de Jalon, lesquels sont lus autrement (lien d'epic)
 * ou laissés de côté, et comment une valeur devient celle d'un champ de Jalon. Les identifiants de type de champ de
 * Jira ne figurent qu'ici.
 */

// -- Imports bibliothèques --
import { toPlainText } from '@jalon/editor'

// -- Imports internes --
import { adfToDocument } from './adf/adf-to-document.js'
import type { AdfContext } from './adf/adf-to-document.js'
import type { JiraFieldDefinition } from './jira-schemas.js'
import type { CustomValue } from './jira-types.js'
import {
  FIELD_NAME_MAX,
  LONG_TEXT_MAX,
  MULTI_SELECT_MAX,
  OPTION_LABEL_MAX,
  TEXT_MAX,
} from '../../fields/fields.types.js'
import type { FieldKind } from '../../fields/fields.types.js'

export type FieldClass =
  | { jiraId: string; name: string; kind: FieldKind }
  | {
      jiraId: string
      name: string
      skip: 'rank' | 'epic link' | 'internal' | 'unsupported'
      describe: string
    }

/**
 * Types de champs personnalisés qui sont la mécanique interne de Jira, pas des données saisies : ignorés sans trace
 * (ni champ, ni description, ni historique). Clé : dernier segment de `schema.custom`. Une ligne de plus suffit.
 */
const INTERNAL_KINDS: Readonly<Record<string, string>> = {
  devsummarycf: 'development summary',
  'jsw-issue-color': 'ticket colour',
  'gh-epic-color': 'epic colour',
  vulnerabilitycf: 'vulnerability links',
  designcf: 'design links',
  'agent-session': 'agent session',
  'automation-session': 'automation session',
}

const TEXT_TYPES = new Set(['textfield', 'url'])
const CHOICE_TYPES = new Set(['select', 'radiobuttons'])
const MULTI_TYPES = new Set(['multiselect', 'multicheckboxes'])

/** Le sous-type de champ de Jira (`textfield`, `float`...), ou à défaut le type de donnée. */
const describe = (definition: JiraFieldDefinition): string =>
  definition.schema?.custom?.split(':')[1] ?? definition.schema?.type ?? 'unknown'

const classify = (definition: JiraFieldDefinition): FieldClass => {
  const { id, name } = definition
  const sub = definition.schema?.custom?.split(':')[1] ?? ''
  const last = definition.schema?.custom?.split(':').at(-1) ?? ''
  const type = definition.schema?.type ?? ''
  const rest = { jiraId: id, name: name.slice(0, FIELD_NAME_MAX) }
  if (sub === 'gh-lexo-rank') {
    return { ...rest, skip: 'rank', describe: 'ranking' }
  }
  if (INTERNAL_KINDS[last] !== undefined) {
    return { ...rest, skip: 'internal', describe: INTERNAL_KINDS[last] }
  }
  if (sub === 'gh-epic-link') {
    return { ...rest, skip: 'epic link', describe: 'epic link' }
  }
  if (type === 'string' && TEXT_TYPES.has(sub)) {
    return { ...rest, kind: 'text' }
  }
  if (type === 'string' && sub === 'textarea') {
    return { ...rest, kind: 'long_text' }
  }
  if (type === 'number') {
    return { ...rest, kind: 'number' }
  }
  if (type === 'date') {
    return { ...rest, kind: 'date' }
  }
  if (type === 'option' && (CHOICE_TYPES.has(sub) || sub === '')) {
    return { ...rest, kind: 'select' }
  }
  if (type === 'array' && definition.schema?.items === 'option' && MULTI_TYPES.has(sub)) {
    return { ...rest, kind: 'multi_select' }
  }

  return { ...rest, skip: 'unsupported', describe: describe(definition) }
}

/** Les champs personnalisés du site, par identifiant. */
export const classifyFields = (
  definitions: readonly JiraFieldDefinition[],
): Map<string, FieldClass> =>
  new Map(
    definitions
      .filter((definition) => definition.custom === true)
      .map((definition) => [definition.id, classify(definition)]),
  )

/** Les noms sans doublon à la casse près ; la première graphie reste. */
export const firstSpellings = (names: readonly string[]): string[] => {
  const first = new Map<string, string>()
  for (const name of names) {
    if (!first.has(name.toLowerCase())) {
      first.set(name.toLowerCase(), name)
    }
  }

  return [...first.values()]
}

const text = (value: unknown, max: number): string | null => {
  const trimmed = typeof value === 'string' ? value.trim() : ''

  return trimmed === '' ? null : trimmed.slice(0, max)
}

const labelOf = (value: unknown): string | null => {
  if (typeof value === 'string') {
    return text(value, OPTION_LABEL_MAX)
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>

    return text(record['value'] ?? record['name'], OPTION_LABEL_MAX)
  }

  return null
}

/** La valeur Jira d'un champ reconnu mise à la forme du champ de Jalon ; `null` quand elle n'a pas la bonne forme. */
export const toCustomValue = (
  kind: FieldKind,
  raw: unknown,
  context: AdfContext,
): CustomValue | null => {
  switch (kind) {
    case 'text':
      return text(raw, TEXT_MAX)
    case 'long_text': {
      const converted = typeof raw === 'string' ? raw : adfToDocument(raw, context).document
      const plain =
        typeof converted === 'string' ? converted : converted === null ? '' : toPlainText(converted)

      return text(plain, LONG_TEXT_MAX)
    }
    case 'number': {
      const number = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw

      return typeof number === 'number' && Number.isFinite(number) ? number : null
    }
    case 'date': {
      const day = typeof raw === 'string' ? raw.slice(0, 10) : ''

      return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null
    }
    case 'select':
      return labelOf(raw)
    case 'multi_select': {
      const labels = Array.isArray(raw)
        ? (raw as unknown[]).map(labelOf).filter((label): label is string => label !== null)
        : []
      const unique = firstSpellings(labels)

      return unique.length === 0 ? null : unique.slice(0, MULTI_SELECT_MAX)
    }
  }
}

/** Texte lisible d'une valeur d'un champ sans équivalent, pour la section « Champs Jira » ; vide quand rien ne se lit. */
export const readableValue = (raw: unknown, context: AdfContext): string => {
  if (typeof raw === 'string') {
    return raw.trim()
  }
  if (typeof raw === 'number' || typeof raw === 'boolean') {
    return String(raw)
  }
  if (Array.isArray(raw)) {
    return (raw as unknown[])
      .map((item) => readableValue(item, context))
      .filter((part) => part !== '')
      .join(', ')
  }
  if (typeof raw === 'object' && raw !== null) {
    const record = raw as Record<string, unknown>
    if (record['type'] === 'doc') {
      const document = adfToDocument(raw, context).document

      return document === null ? '' : toPlainText(document)
    }
    for (const name of ['displayName', 'value', 'name']) {
      if (typeof record[name] === 'string') {
        return record[name].trim()
      }
    }
  }

  return ''
}
