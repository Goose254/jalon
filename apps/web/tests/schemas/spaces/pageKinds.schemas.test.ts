import { describe, expect, it } from 'vitest'

import {
  parsePage,
  parsePageChildren,
  parsePageListing,
  parseReferences,
  parseRelations,
} from '@/schemas/spaces/spaces.schemas'

const node = {
  id: 'p1',
  parentId: null,
  title: 'Accueil',
  rank: 'a',
  viewRestricted: false,
  editRestricted: false,
}

describe('genre et icône des pages', () => {
  it("lit une page d'une version plus ancienne comme une page sans icône", () => {
    const [read] = parsePageChildren({ pages: [{ ...node, hasChildren: false }] })

    expect(read).toMatchObject({ kind: 'page', icon: null, iconColor: null })
  })

  it('lit un dossier et son icône, et ramène un nom hors du catalogue à rien', () => {
    const [folder, odd] = parsePageChildren({
      pages: [
        { ...node, kind: 'folder', icon: 'book', iconColor: 'info', hasChildren: true },
        {
          ...node,
          id: 'p2',
          icon: 'inconnue',
          iconColor: '#fff',
          kind: 'étrange',
          hasChildren: false,
        },
      ],
    })

    expect(folder).toMatchObject({ kind: 'folder', icon: 'book', iconColor: 'info' })
    expect(odd).toMatchObject({ kind: 'page', icon: null, iconColor: null })
  })

  it('lit la liste d un dossier avec la dernière modification', () => {
    const listing = parsePageListing({
      items: [
        {
          ...node,
          hasChildren: false,
          updatedAt: '2026-11-19T09:00:00.000Z',
          lastEditor: { id: 'u1', displayName: 'Ada' },
        },
      ],
      truncated: false,
    })

    expect(listing.items[0]).toMatchObject({ kind: 'page', lastEditor: { displayName: 'Ada' } })
  })

  it('porte le genre et l icône sur les éléments cités, les liens et les ancêtres', () => {
    const items = parseReferences(
      {
        items: [
          {
            kind: 'page',
            id: 'p1',
            title: 'Dossier',
            pageKind: 'folder',
            icon: 'rocket',
            iconColor: null,
            spaceId: 's',
            spaceKey: 'W',
          },
        ],
      },
      'items',
    )
    expect(items[0]).toMatchObject({ pageKind: 'folder', icon: 'rocket' })

    const relations = parseRelations({
      items: [
        {
          id: 'r1',
          note: 'voir',
          createdAt: '2026-11-19T09:00:00.000Z',
          target: {
            kind: 'issue',
            id: 'i1',
            key: 'PRJ-1',
            title: 'Ticket',
            projectId: 'pr',
            number: 1,
          },
        },
      ],
    })
    expect(relations[0]).toMatchObject({ note: 'voir', target: { kind: 'issue', key: 'PRJ-1' } })

    const page = parsePage({
      ...node,
      spaceId: 's',
      spaceKey: 'W',
      content: {},
      contentFlagged: false,
      author: null,
      lastEditor: null,
      archivedAt: null,
      createdAt: 'x',
      updatedAt: 'x',
      ancestors: [{ id: 'a', title: 'Racine', kind: 'folder', icon: 'book', iconColor: null }],
      permissions: [],
    })
    expect(page.ancestors[0]).toMatchObject({ kind: 'folder', icon: 'book' })
  })
})
