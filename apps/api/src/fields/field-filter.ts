// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { TEXT_MAX } from './fields.types.js'
import type { CustomFieldView, FieldKind } from './fields.types.js'

/** Préfixe des paramètres de la liste qui filtrent sur un champ : `cf.<clé>=<valeur>`. */
export const FILTER_PREFIX = 'cf.'

/** Un filtre validé : `text` cherche une sous-chaîne, `number` et `date` une égalité, `option` un choix. */
export type CustomFilter =
  | { key: string; kind: 'text'; value: string }
  | { key: string; kind: 'number'; value: number }
  | { key: string; kind: 'date'; value: string }
  | { key: string; kind: 'option'; value: string; multiple: boolean }

const DATE = z.iso.date()
const OPTION_ID = z.uuid()

const filterOf = (field: CustomFieldView, raw: string): CustomFilter | null => {
  const kind: FieldKind = field.kind
  switch (kind) {
    case 'text':
    case 'long_text':
      return raw.length >= 1 && raw.length <= TEXT_MAX
        ? { key: field.key, kind: 'text', value: raw }
        : null
    case 'number': {
      const value = Number(raw)

      return raw.trim() !== '' && Number.isFinite(value)
        ? { key: field.key, kind: 'number', value }
        : null
    }
    case 'date':
      return DATE.safeParse(raw).success ? { key: field.key, kind: 'date', value: raw } : null
    case 'select':
    case 'multi_select':
      return OPTION_ID.safeParse(raw).success
        ? { key: field.key, kind: 'option', value: raw, multiple: kind === 'multi_select' }
        : null
  }
}

/**
 * Les filtres des paramètres `cf.<clé>` d'une requête ; `null` quand l'un est invalide : une clé qui n'est pas celle
 * d'un champ actif du projet, une valeur répétée ou qui ne convient pas au genre du champ.
 */
export const parseFilters = (
  query: Record<string, unknown>,
  fields: readonly CustomFieldView[],
): CustomFilter[] | null => {
  const filters: CustomFilter[] = []
  for (const [name, raw] of Object.entries(query)) {
    if (!name.startsWith(FILTER_PREFIX)) {
      continue
    }
    const field = fields.find((candidate) => candidate.key === name.slice(FILTER_PREFIX.length))
    const filter =
      field === undefined || field.archived || typeof raw !== 'string' ? null : filterOf(field, raw)
    if (filter === null) {
      return null
    }
    filters.push(filter)
  }

  return filters
}
