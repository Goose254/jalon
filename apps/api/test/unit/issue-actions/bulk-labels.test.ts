import { describe, expect, it } from 'vitest'

import { labelsAfter } from '../../../src/issue-actions/bulk/bulk-labels.js'

describe('étiquettes d un lot', () => {
  it('ajoute et retire sans tenir compte de la casse, la première graphie restant', () => {
    expect(
      labelsAfter(['Front', 'api'], { kind: 'labels', add: ['API', 'Neuf'], remove: ['front'] }),
    ).toEqual(['api', 'Neuf'])
  })

  it('rend null quand rien ne change', () => {
    expect(labelsAfter(['a'], { kind: 'labels', add: ['A'] })).toBeNull()
    expect(labelsAfter(['a'], { kind: 'labels', remove: ['z'] })).toBeNull()
    expect(labelsAfter([], { kind: 'labels' })).toBeNull()
  })

  it('refuse un résultat au-delà du maximum', () => {
    const current = Array.from({ length: 20 }, (_, index) => `l${index}`)

    expect(labelsAfter(current, { kind: 'labels', add: ['une de trop'] })).toBe('too_many')
  })
})
