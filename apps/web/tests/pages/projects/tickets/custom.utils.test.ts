import { describe, expect, it } from 'vitest'

import {
  applicableFields,
  customBody,
  displayValue,
  inputFromValue,
  missingRequired,
  valueOfInput,
} from '@/pages/projects/tickets/shared/custom.utils'
import type { FieldDefinition } from '@/types/issues/definitions.types'
import { FIELDS, OPTION_IDS, TYPE_IDS } from '@tests/e2e/support/ticketsData'

const fields = FIELDS as unknown as FieldDefinition[]
const [client, env, estimate] = fields as [FieldDefinition, FieldDefinition, FieldDefinition]

describe('applicableFields', () => {
  it("ne garde que les champs du type, hors archivés, dans l'ordre", () => {
    expect(applicableFields(fields, TYPE_IDS.task).map((field) => field.key)).toEqual([
      'environnement',
      'estimation',
    ])
    expect(applicableFields(fields, TYPE_IDS.bug).map((field) => field.key)).toEqual([
      'client',
      'environnement',
      'estimation',
    ])
    expect(applicableFields([{ ...client, archived: true }], TYPE_IDS.bug)).toEqual([])
  })
})

describe('saisie et valeurs', () => {
  it('construit le corps custom en omettant les champs vides', () => {
    expect(
      customBody(fields, { client: ' Société Exemple ', environnement: '', estimation: '3,5' }),
    ).toEqual({
      client: 'Société Exemple',
      estimation: 3.5,
    })
  })

  it('liste les champs obligatoires sans saisie', () => {
    expect(missingRequired(fields, { client: '  ' })).toEqual(['client'])
    expect(missingRequired(fields, { client: 'x' })).toEqual([])
  })

  it('efface avec null et lit un choix multiple', () => {
    expect(valueOfInput(estimate, '')).toBeNull()
    const multi: FieldDefinition = { ...env, kind: 'multi_select' }

    expect(valueOfInput(multi, ['a', 'b'])).toEqual(['a', 'b'])
    expect(valueOfInput(multi, [])).toBeNull()
  })

  it('relit la valeur servie par un ticket comme saisie et comme texte', () => {
    const choice = { id: OPTION_IDS.prod, label: 'Production' }

    expect(inputFromValue(env, choice)).toBe(OPTION_IDS.prod)
    expect(inputFromValue({ ...env, kind: 'multi_select' }, [choice])).toEqual([OPTION_IDS.prod])
    expect(inputFromValue(estimate, undefined)).toBe('')
    expect(displayValue(env, choice)).toBe('Production')
    expect(
      displayValue({ ...env, kind: 'multi_select' }, [choice, { id: 'b', label: 'Recette' }]),
    ).toBe('Production, Recette')
    // Intl sépare les milliers par une espace fine insécable.
    expect(displayValue(estimate, 1234.5).replace(/\s/g, ' ')).toBe('1 234,5')
    expect(displayValue({ ...estimate, kind: 'date' }, '2026-12-01')).toBe('1 décembre 2026')
  })
})
