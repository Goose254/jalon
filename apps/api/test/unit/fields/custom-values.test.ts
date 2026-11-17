import { describe, expect, it } from 'vitest'

import { planCustom, resolveCustom } from '../../../src/fields/custom-values.js'
import type { CustomFieldView } from '../../../src/fields/fields.types.js'

const TYPE = '00000000-0000-7000-8000-0000000000a1'
const OTHER_TYPE = '00000000-0000-7000-8000-0000000000a2'
const RED = '00000000-0000-7000-8000-0000000000b1'
const BLUE = '00000000-0000-7000-8000-0000000000b2'

const field = (overrides: Partial<CustomFieldView>): CustomFieldView => ({
  id: overrides.key ?? 'id',
  key: 'note',
  name: 'Note',
  kind: 'text',
  required: false,
  position: 0,
  typeIds: [],
  archived: false,
  options: [],
  ...overrides,
})

const COLOR = field({
  key: 'color',
  kind: 'select',
  options: [
    { id: RED, label: 'Rouge', position: 0, archived: true },
    { id: BLUE, label: 'Bleu', position: 1, archived: false },
  ],
})

const plan = (fields: CustomFieldView[], input: Record<string, unknown>, stored = {}) =>
  planCustom({ fields, stored, input, typeId: TYPE, creating: false, typeChanged: false })

describe('valeurs des champs personnalisés', () => {
  it('sert les champs actifs du type, les choix avec libellé (archivé compris), sans les autres', () => {
    const fields = [
      COLOR,
      field({ key: 'note' }),
      field({ key: 'bug', typeIds: [OTHER_TYPE] }),
      field({ key: 'old', archived: true }),
    ]

    expect(
      resolveCustom({ color: RED, note: 'A', bug: 'x', old: 'y', ghost: 'z' }, TYPE, fields),
    ).toEqual({
      color: { id: RED, label: 'Rouge' },
      note: 'A',
    })
  })

  it('refuse les valeurs hors genre et les choix archivés', () => {
    expect(plan([COLOR], { color: RED }).kind).toBe('invalid')
    expect(plan([COLOR], { color: BLUE }).kind).toBe('ok')
    expect(plan([field({ kind: 'number' })], { note: Number.POSITIVE_INFINITY }).kind).toBe(
      'invalid',
    )
    expect(plan([field({ kind: 'date' })], { note: '2027-13-01' }).kind).toBe('invalid')
  })

  it('un tableau vide efface un choix multiple', () => {
    const multi = field({ key: 'tags', kind: 'multi_select', options: COLOR.options })

    expect(plan([multi], { tags: [] }, { tags: [BLUE] })).toMatchObject({ kind: 'ok', stored: {} })
    expect(plan([{ ...multi, required: true }], { tags: [] }, { tags: [BLUE] }).kind).toBe(
      'invalid',
    )
  })

  it('liste les champs obligatoires manquants à la création et au changement de type seulement', () => {
    const fields = [
      field({ key: 'a', required: true }),
      field({ key: 'b', required: true, typeIds: [OTHER_TYPE] }),
    ]

    expect(plan(fields, {})).toMatchObject({ kind: 'ok' })
    expect(
      planCustom({
        fields,
        stored: {},
        input: {},
        typeId: TYPE,
        creating: true,
        typeChanged: false,
      }),
    ).toEqual({
      kind: 'missing',
      keys: ['a'],
    })
    expect(
      planCustom({
        fields,
        stored: { a: 'x' },
        input: {},
        typeId: OTHER_TYPE,
        creating: false,
        typeChanged: true,
      }),
    ).toEqual({ kind: 'missing', keys: ['b'] })
  })
})
