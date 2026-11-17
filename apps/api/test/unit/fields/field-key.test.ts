import { describe, expect, it } from 'vitest'

import { freeKey, keyFromName } from '../../../src/fields/field-key.js'

describe('clé d un champ', () => {
  it('tire une clé en minuscules sans accents, avec des soulignés', () => {
    expect(keyFromName('Date de livraison')).toBe('date_de_livraison')
    expect(keyFromName('  Priorité Client !! ')).toBe('priorite_client')
    expect(keyFromName('Coût (EUR)')).toBe('cout_eur')
  })

  it('commence toujours par une lettre et reste bornée', () => {
    expect(keyFromName('2e relecture')).toBe('f_2e_relecture')
    expect(keyFromName('???')).toBe('field')
    expect(keyFromName('a'.repeat(100))).toHaveLength(40)
    expect(keyFromName(`${'a'.repeat(39)} b`)).toBe('a'.repeat(39))
  })

  it('choisit la première clé libre', () => {
    expect(freeKey('budget', new Set())).toBe('budget')
    expect(freeKey('budget', new Set(['budget', 'budget_2']))).toBe('budget_3')
  })
})
