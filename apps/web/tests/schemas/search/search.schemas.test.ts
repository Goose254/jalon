import { describe, expect, it } from 'vitest'

import { parseSearchResults } from '@/schemas/search/search.schemas'

describe('parseSearchResults', () => {
  it('lit un résultat avec ses passages et son extrait', () => {
    const [hit] = parseSearchResults({
      results: [
        {
          key: 'ALP-4',
          number: 4,
          projectId: 'p1',
          title: 'Page de connexion',
          titleMatches: [{ start: 8, end: 17 }],
          status: { name: 'En cours', category: 'in_progress' },
          excerpt: { text: 'La connexion échoue', matches: [{ start: 3, end: 12 }] },
        },
      ],
    })

    expect(hit?.excerpt?.matches).toEqual([{ start: 3, end: 12 }])
  })

  it('lit un ticket sans genre comme un ticket, et une page par son genre', () => {
    const [issue, page] = parseSearchResults({
      results: [
        {
          key: 'ALP-4',
          number: 4,
          projectId: 'p1',
          title: 'Connexion',
          titleMatches: [],
          status: { name: 'En cours', category: 'in_progress' },
          excerpt: null,
        },
        {
          kind: 'page',
          id: 'pg1',
          title: 'Guide',
          titleMatches: [{ start: 0, end: 5 }],
          spaceId: 's1',
          spaceKey: 'WIKI',
          excerpt: null,
        },
      ],
    })

    expect(issue?.kind).toBe('issue')
    expect(page?.kind).toBe('page')
    expect(page && page.kind === 'page' ? page.spaceKey : '').toBe('WIKI')
  })

  it('refuse une catégorie inconnue', () => {
    expect(() =>
      parseSearchResults({
        results: [
          {
            key: 'A-1',
            number: 1,
            projectId: 'p',
            title: 't',
            titleMatches: [],
            status: { name: 'x', category: 'blocked' },
            excerpt: null,
          },
        ],
      }),
    ).toThrow()
  })
})
