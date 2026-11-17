import { describe, expect, it } from 'vitest'

import { areasForScope, countSelected, diffKeys } from '@/pages/admin/roles/roles.utils'
import { CATALOGUE } from '@tests/utils/authzFixtures'

describe('areasForScope', () => {
  it('ne garde que les clés valides pour la portée et retire les domaines vides', () => {
    const project = areasForScope(CATALOGUE, 'project')
    const instance = areasForScope(CATALOGUE, 'instance')

    expect(project.map((area) => area.area)).toEqual(['issue', 'project'])
    expect(instance.map((area) => area.area)).toEqual(['instance'])
  })
})

describe('diffKeys', () => {
  const order = ['a', 'b', 'c', 'd']

  it("liste les clés ajoutées et retirées dans l'ordre du catalogue", () => {
    const diff = diffKeys(['d', 'a'], new Set(['a', 'c', 'b']), order)

    expect(diff).toEqual({ added: ['b', 'c'], removed: ['d'] })
  })

  it('ne signale rien quand le brouillon égale le rôle enregistré', () => {
    expect(diffKeys(['a', 'b'], new Set(['b', 'a']), order)).toEqual({ added: [], removed: [] })
  })

  it('range une clé inconnue du catalogue après les autres', () => {
    expect(diffKeys([], new Set(['zz', 'a']), order).added).toEqual(['a', 'zz'])
  })
})

describe('countSelected', () => {
  it("compte les clés cochées d'un domaine", () => {
    const [issue] = areasForScope(CATALOGUE, 'project')

    expect(countSelected(issue!, new Set(['issue.create', 'project.read']))).toBe(1)
  })
})
