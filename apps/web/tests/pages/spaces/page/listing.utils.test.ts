import { describe, expect, it } from 'vitest'

import { LISTING_ORDERS, orderOfValue } from '@/pages/spaces/page/listing.utils'

describe('orderOfValue', () => {
  it('lit chaque ordre proposé', () => {
    expect(LISTING_ORDERS.map(orderOfValue)).toEqual([
      { sort: 'manual', order: 'asc' },
      { sort: 'title', order: 'asc' },
      { sort: 'title', order: 'desc' },
      { sort: 'updated', order: 'desc' },
      { sort: 'updated', order: 'asc' },
    ])
  })

  it('retombe sur la place choisie à la main pour une valeur inconnue', () => {
    expect(orderOfValue('poids:asc')).toEqual({ sort: 'manual', order: 'asc' })
    expect(orderOfValue('')).toEqual({ sort: 'manual', order: 'asc' })
  })
})
