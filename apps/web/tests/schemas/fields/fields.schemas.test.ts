import { describe, expect, it } from 'vitest'

import {
  fieldNameSchema,
  optionLabelSchema,
  parseField,
  parseFields,
} from '@/schemas/fields/fields.schemas'

const FIELD = {
  id: 'f',
  key: 'urgence',
  name: 'Urgence',
  kind: 'select',
  required: true,
  position: 0,
  typeIds: [],
  archived: false,
  options: [{ id: 'o', label: 'Forte', position: 0, archived: false }],
}

describe('champs', () => {
  it('lit un champ et la liste des champs', () => {
    expect(parseField(FIELD)).toEqual(FIELD)
    expect(parseFields({ fields: [FIELD] })).toEqual([FIELD])
  })

  it('refuse un genre inconnu', () => {
    expect(() => parseField({ ...FIELD, kind: 'color' })).toThrow()
  })

  it("borne les noms de champ à 60 et les libellés d'option à 100", () => {
    expect(fieldNameSchema.safeParse('x'.repeat(60)).success).toBe(true)
    expect(fieldNameSchema.safeParse('x'.repeat(61)).success).toBe(false)
    expect(optionLabelSchema.safeParse('x'.repeat(100)).success).toBe(true)
    expect(optionLabelSchema.safeParse(' ').success).toBe(false)
  })
})
