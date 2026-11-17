import { describe, expect, it } from 'vitest'

import { neighbourOf, swapIds } from '@/pages/projects/settings/shared/order.utils'

describe('swapIds', () => {
  it('échange deux identifiants et garde le reste en place', () => {
    expect(swapIds(['a', 'b', 'c', 'd'], 'b', 'c')).toEqual(['a', 'c', 'b', 'd'])
    expect(swapIds(['a', 'b', 'c', 'd'], 'a', 'd')).toEqual(['d', 'b', 'c', 'a'])
  })

  it('laisse la liste telle quelle quand un identifiant manque', () => {
    expect(swapIds(['a', 'b'], 'a', 'z')).toEqual(['a', 'b'])
  })

  it("ne modifie pas la liste d'origine", () => {
    const ids = ['a', 'b']
    swapIds(ids, 'a', 'b')
    expect(ids).toEqual(['a', 'b'])
  })
})

describe('neighbourOf', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]

  it('rend le voisin dans le sens demandé', () => {
    expect(neighbourOf(items, 'b', -1)).toEqual({ id: 'a' })
    expect(neighbourOf(items, 'b', 1)).toEqual({ id: 'c' })
  })

  it('ne rend rien au bout de la liste', () => {
    expect(neighbourOf(items, 'a', -1)).toBeUndefined()
    expect(neighbourOf(items, 'c', 1)).toBeUndefined()
  })
})
