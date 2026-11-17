// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { LONG_TEXT_MAX, MULTI_SELECT_MAX, TEXT_MAX } from './fields.types.js'
import type {
  CustomChangeRow,
  CustomFieldView,
  ServedValue,
  StoredCustom,
  StoredValue,
} from './fields.types.js'

const DATE = z.iso.date()
const OPTION_ID = z.uuid()

/** Vrai quand le champ est actif et concerne ce type de ticket. */
export const applies = (field: CustomFieldView, typeId: string): boolean =>
  !field.archived && (field.typeIds.length === 0 || field.typeIds.includes(typeId))

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length >= 1 && value.length <= max

const activeOption = (field: CustomFieldView, id: unknown): id is string =>
  typeof id === 'string' &&
  OPTION_ID.safeParse(id).success &&
  field.options.some((option) => option.id === id && !option.archived)

/** La valeur rangée pour une valeur reçue, ou `null` quand elle ne convient pas au genre du champ. */
const parseValue = (field: CustomFieldView, raw: unknown): StoredValue | null => {
  switch (field.kind) {
    case 'text':
      return isText(raw, TEXT_MAX) ? raw : null
    case 'long_text':
      return isText(raw, LONG_TEXT_MAX) ? raw : null
    case 'number':
      return typeof raw === 'number' && Number.isFinite(raw) ? raw : null
    case 'date':
      return typeof raw === 'string' && DATE.safeParse(raw).success ? raw : null
    case 'select':
      return activeOption(field, raw) ? raw : null
    case 'multi_select':
      return Array.isArray(raw) &&
        raw.length <= MULTI_SELECT_MAX &&
        new Set(raw).size === raw.length &&
        raw.every((id) => activeOption(field, id))
        ? (raw as string[])
        : null
  }
}

const optionOf = (field: CustomFieldView, id: unknown): { id: string; label: string } | null => {
  const option = field.options.find((candidate) => candidate.id === id)

  return option === undefined ? null : { id: option.id, label: option.label }
}

/** Valeur rangée vers valeur servie : les choix deviennent `{id, label}` (un choix archivé garde son libellé). */
export const serve = (field: CustomFieldView, stored: unknown): ServedValue => {
  if (field.kind === 'select') {
    return optionOf(field, stored)
  }
  if (field.kind === 'multi_select') {
    return Array.isArray(stored)
      ? stored.flatMap((id) => {
          const option = optionOf(field, id)

          return option === null ? [] : [option]
        })
      : []
  }

  return typeof stored === 'string' || typeof stored === 'number' ? stored : null
}

/** Valeurs rangées dans un ticket, lues sans présumer de leur forme. */
export const storedOf = (raw: unknown): StoredCustom =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as StoredCustom) : {}

/** Ce que `IssueView.custom` sert : les champs actifs qui concernent le type du ticket, par clé de champ. */
export const resolveCustom = (
  raw: unknown,
  typeId: string,
  fields: readonly CustomFieldView[],
): Record<string, ServedValue> => {
  const stored = storedOf(raw)
  const served: Record<string, ServedValue> = {}
  for (const field of fields) {
    if (applies(field, typeId) && stored[field.key] !== undefined) {
      served[field.key] = serve(field, stored[field.key])
    }
  }

  return served
}

export type PlanInput = {
  fields: readonly CustomFieldView[]
  /** Valeurs déjà rangées dans le ticket (vide à la création). */
  stored: StoredCustom
  /** Le corps reçu : une valeur par clé, `null` pour effacer. */
  input: Record<string, unknown>
  /** Le type que le ticket aura après l'écriture. */
  typeId: string
  creating: boolean
  typeChanged: boolean
}

export type Plan =
  | { kind: 'ok'; stored: StoredCustom; rows: CustomChangeRow[] }
  | { kind: 'invalid' }
  | { kind: 'missing'; keys: string[] }

const sameValue = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/**
 * Applique les valeurs reçues aux valeurs rangées : seules les clés présentes changent, les autres valeurs (celles d'un
 * champ qui ne concerne pas ce type, ou archivé) restent telles quelles. Une clé inconnue, archivée ou qui ne concerne
 * pas le type, une valeur qui ne convient pas ou l'effacement d'un champ obligatoire est `invalid`. À la création et
 * au changement de type, un champ obligatoire du type sans valeur est `missing`.
 */
export const planCustom = (plan: PlanInput): Plan => {
  const byKey = new Map(plan.fields.map((field) => [field.key, field]))
  const stored: StoredCustom = { ...plan.stored }
  const rows: CustomChangeRow[] = []
  for (const [key, raw] of Object.entries(plan.input)) {
    const field = byKey.get(key)
    if (field === undefined || !applies(field, plan.typeId)) {
      return { kind: 'invalid' }
    }
    const cleared =
      raw === null || (field.kind === 'multi_select' && Array.isArray(raw) && raw.length === 0)
    const value = cleared ? null : parseValue(field, raw)
    if ((cleared && field.required) || (!cleared && value === null)) {
      return { kind: 'invalid' }
    }
    const before = stored[key]
    if (sameValue(before, value ?? undefined)) {
      continue
    }
    rows.push({
      field: `custom:${key}`,
      before: before === undefined ? null : serve(field, before),
      after: value === null ? null : serve(field, value),
    })
    if (value === null) {
      delete stored[key]
    } else {
      stored[key] = value
    }
  }
  if (plan.creating || plan.typeChanged) {
    const keys = plan.fields
      .filter(
        (field) => field.required && applies(field, plan.typeId) && stored[field.key] === undefined,
      )
      .map((field) => field.key)
    if (keys.length > 0) {
      return { kind: 'missing', keys }
    }
  }

  return { kind: 'ok', stored, rows }
}
