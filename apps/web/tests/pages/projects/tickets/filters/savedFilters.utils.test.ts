import { describe, expect, it } from 'vitest'

import type { FilterScope } from '@/pages/projects/tickets/filters/filters.types'
import {
  applicationOf,
  canChange,
  queryToSave,
  savedFilterErrorKey,
} from '@/pages/projects/tickets/filters/saved/savedFilters.utils'
import { ApiClientError } from '@/services/api/client'
import type { SavedFilter } from '@/types/filters/filters.types'

const SAVED: SavedFilter = {
  id: 'f1',
  name: 'Bugs ouverts',
  projectId: 'p1',
  query: { priority: ['high'] },
  shared: true,
  owner: { id: 'u2', displayName: 'Sam Durand' },
  mine: false,
  createdAt: '2026-11-17T09:00:00.000Z',
  updatedAt: '2026-11-17T09:00:00.000Z',
}

describe('queryToSave', () => {
  it("retire le projet d'un filtre de projet et les champs d'un filtre sur tous les projets", () => {
    const filters = { q: 'x', project: ['p1'], cf: { env: 'o1' }, status: [] }

    expect(queryToSave(filters, 'p1')).toEqual({ q: 'x', cf: { env: 'o1' } })
    expect(queryToSave(filters, null)).toEqual({ q: 'x', project: ['p1'] })
  })
})

describe('canChange', () => {
  it('accorde le propriétaire, ou qui gère le projet pour un filtre partagé', () => {
    expect(canChange({ ...SAVED, mine: true }, false)).toBe(true)
    expect(canChange(SAVED, false)).toBe(false)
    expect(canChange(SAVED, true)).toBe(true)
    expect(canChange({ ...SAVED, shared: false }, true)).toBe(false)
  })
})

describe('applicationOf', () => {
  const scope = (projectId: string | null): FilterScope =>
    ({ projectId, viewParams: () => ({ vue: 'none' }) }) as unknown as FilterScope

  it("complète l'avancement sur tous les projets, pas sur un projet", () => {
    expect(applicationOf(SAVED, scope(null)).filters.category).toEqual([
      'todo',
      'in_progress',
      'done',
    ])
    expect(applicationOf(SAVED, scope('p1')).filters).toEqual({ priority: ['high'] })
    expect(applicationOf(SAVED, scope(null)).params).toEqual({ vue: 'none' })
  })
})

describe('savedFilterErrorKey', () => {
  const failure = (status: number, payload: unknown = {}): Error =>
    new ApiClientError(status, 'x', payload)

  it('distingue la limite, le refus, le filtre disparu et la valeur refusée', () => {
    expect(savedFilterErrorKey(failure(409, { reason: 'filter_limit' }))).toBe('filter_limit')
    expect(savedFilterErrorKey(failure(403))).toBe('forbidden')
    expect(savedFilterErrorKey(failure(404))).toBe('notFound')
    expect(savedFilterErrorKey(failure(400))).toBe('invalid')
    expect(savedFilterErrorKey(failure(500))).toBe('generic')
  })
})
