import { describe, expect, it } from 'vitest'

import {
  filterNameSchema,
  parseSavedFilters,
  parseSavedQuery,
} from '@/schemas/filters/filters.schemas'

describe('parseSavedQuery', () => {
  it('lit une requête enregistrée et écarte ce qui ne se lit pas', () => {
    expect(parseSavedQuery({ status: ['a'], watching: true, cf: { env: 'x' } })).toEqual({
      status: ['a'],
      watching: true,
      cf: { env: 'x' },
    })
    expect(parseSavedQuery({ priority: ['urgent'] })).toEqual({})
  })

  it('garde la date de dernière modification', () => {
    expect(parseSavedQuery({ updatedBefore: '2026-11-26' })).toEqual({
      updatedBefore: '2026-11-26',
    })
  })
})

describe('parseSavedFilters', () => {
  it('lit la liste des filtres', () => {
    const filters = parseSavedFilters({
      filters: [
        {
          id: 'f1',
          name: 'Mes bugs',
          projectId: null,
          query: { assignee: ['me'] },
          shared: false,
          owner: { id: 'u1', displayName: 'Ada Admin' },
          mine: true,
          createdAt: '2026-11-17T09:00:00.000Z',
          updatedAt: '2026-11-17T09:00:00.000Z',
        },
      ],
    })

    expect(filters[0]?.query).toEqual({ assignee: ['me'] })
  })
})

describe('filterNameSchema', () => {
  it('rogne le nom et le borne à cent caractères', () => {
    expect(filterNameSchema.parse('  Bugs  ')).toBe('Bugs')
    expect(filterNameSchema.safeParse('   ').success).toBe(false)
    expect(filterNameSchema.safeParse('x'.repeat(101)).success).toBe(false)
  })
})
