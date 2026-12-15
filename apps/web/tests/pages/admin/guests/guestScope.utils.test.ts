import { describe, expect, it } from 'vitest'

import { scopeOfValue, scopeOptions, scopeValue } from '@/pages/admin/guests/guestScope.utils'

const CHOICES = [
  { kind: 'project' as const, id: 'p1', name: 'Portail' },
  { kind: 'space' as const, id: 's1', name: 'Documentation' },
]

describe("choix des portées d'un invité", () => {
  it('lit une valeur de liste, et refuse la valeur vide ou inconnue', () => {
    expect(scopeOfValue(scopeValue(CHOICES[0]!))).toEqual({ kind: 'project', id: 'p1' })
    expect(scopeOfValue('')).toBeNull()
    expect(scopeOfValue('team:x')).toBeNull()
    expect(scopeOfValue('space:')).toBeNull()
  })

  it('nomme le genre de chaque portée et retire celles déjà rattachées', () => {
    const labels = { project: 'Projet', space: 'Espace' }

    expect(scopeOptions(CHOICES, labels)).toEqual([
      { value: 'project:p1', label: 'Projet : Portail' },
      { value: 'space:s1', label: 'Espace : Documentation' },
    ])
    expect(scopeOptions(CHOICES, labels, [CHOICES[0]!])).toEqual([
      { value: 'space:s1', label: 'Espace : Documentation' },
    ])
  })
})
