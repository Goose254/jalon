import type { Document } from '@jalon/editor'
import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { RichTextView } from '@/components/ui/organisms/editor/RichTextView'
import { resolvePages } from '@/services/spaces/references.service'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

vi.mock('@/services/spaces/references.service', () => ({ resolvePages: vi.fn() }))

const VISIBLE = '30000000-0000-4000-8000-000000000003'
const HIDDEN = '30000000-0000-4000-8000-000000000004'

const doc = (...pageIds: string[]): Document =>
  ({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: pageIds.map((pageId: string) => ({ type: 'pageRef', attrs: { pageId } })),
      },
    ],
  }) as Document

describe('pastille de page dans un ticket', () => {
  beforeEach(() => {
    vi.mocked(resolvePages).mockImplementation((ids: readonly string[]) =>
      Promise.resolve(
        ids.includes(VISIBLE)
          ? [
              {
                kind: 'page' as const,
                id: VISIBLE,
                title: 'Guide',
                pageKind: 'page' as const,
                icon: null,
                iconColor: null,
                spaceId: 's1',
                spaceKey: 'DOC',
              },
            ]
          : [],
      ),
    )
  })

  it('montre le titre et le lien de la page lisible', async () => {
    renderWithProviders(<RichTextView document={doc(VISIBLE)} />)

    const link = await screen.findByRole('link', { name: /Guide/ })
    expect(link.getAttribute('href')).toBe(`/espaces/DOC/pages/${VISIBLE}`)
  })

  it('affiche la pastille neutre pour une page que la personne ne lit pas, sans titre ni lien', async () => {
    renderWithProviders(<RichTextView document={doc(HIDDEN)} />)

    const chip = await screen.findByText('Page inaccessible')
    expect(chip.getAttribute('data-state')).toBe('inaccessible')
    expect(chip.getAttribute('href')).toBeNull()
  })
})
