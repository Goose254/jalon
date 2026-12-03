import { afterEach, describe, expect, it, vi } from 'vitest'

import { fetchSearch, isSearchable } from '@/services/search/search.service'
import { callsTo, mockApi } from '@tests/utils/mockApi'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('isSearchable', () => {
  it('laisse partir deux caractères, ou un chiffre seul qui désigne un numéro de ticket', () => {
    expect(isSearchable('7')).toBe(true)
    expect(isSearchable('bs')).toBe(true)
    expect(isSearchable('a')).toBe(false)
    expect(isSearchable('')).toBe(false)
  })
})

describe('fetchSearch', () => {
  it('envoie le projet ouvert comme contexte, et le marque archivé quand le serveur le dit', async () => {
    const fetchMock = mockApi({
      'GET /api/search': () => ({
        body: {
          results: [
            {
              kind: 'issue',
              key: 'BSN-7',
              number: 7,
              projectId: 'p1',
              title: 'Archivé',
              titleMatches: [],
              status: { name: 'Terminé', category: 'done' },
              excerpt: null,
              archived: true,
            },
            {
              kind: 'issue',
              key: 'ALP-7',
              number: 7,
              projectId: 'p2',
              title: 'Actif',
              titleMatches: [],
              status: { name: 'À faire', category: 'todo' },
              excerpt: null,
            },
          ],
        },
      }),
    })

    const hits = await fetchSearch('7', [], undefined, 'p1')

    const [call] = callsTo(fetchMock, 'GET /api/search')
    expect(call?.searchParams.get('q')).toBe('7')
    expect(call?.searchParams.get('context')).toBe('p1')
    expect(hits.map((hit) => (hit.kind === 'issue' ? hit.archived : null))).toEqual([true, false])
  })
})
