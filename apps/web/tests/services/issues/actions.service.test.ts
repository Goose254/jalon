import { describe, expect, it } from 'vitest'

import { bulkChunks, exportUrl, mergeBulk } from '@/services/issues/actions.service'

describe('export', () => {
  it('reprend les filtres et le tri de la liste, et le format', () => {
    const url = exportUrl({
      projectId: 'p 1',
      format: 'csv',
      filters: { status: ['a', 'b'], sort: 'updated', order: 'asc', cf: { team: 'Alpha' } },
    })
    const [path, query] = url.split('?')

    expect(path).toBe('/api/projects/p%201/exports/issues')
    const params = new URLSearchParams(query)
    expect(params.getAll('status')).toEqual(['a', 'b'])
    expect(params.get('sort')).toBe('updated')
    expect(params.get('cf.team')).toBe('Alpha')
    expect(params.get('format')).toBe('csv')
  })
})

describe('lots', () => {
  it('découpe les identifiants par 200 au plus', () => {
    const ids = Array.from({ length: 450 }, (_, index) => String(index))

    expect(bulkChunks(ids).map((chunk) => chunk.length)).toEqual([200, 200, 50])
    expect(bulkChunks([])).toEqual([])
  })

  it('réunit les réponses des lots, ordre et totaux compris', () => {
    const outcome = (id: string, status: 'done' | 'skipped') => ({
      id,
      key: id,
      title: null,
      status,
      reason: status === 'done' ? null : 'unchanged',
    })

    const merged = mergeBulk([
      { results: [outcome('1', 'done')], summary: { done: 1, skipped: 0, failed: 0 } },
      { results: [outcome('2', 'skipped')], summary: { done: 0, skipped: 1, failed: 0 } },
    ])

    expect(merged.results.map((entry) => entry.id)).toEqual(['1', '2'])
    expect(merged.summary).toEqual({ done: 1, skipped: 1, failed: 0 })
  })
})
