import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { FilterBlock } from '@/pages/home/FilterBlock'
import { homeFilterBlock } from '@tests/utils/homeFixtures'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('bloc de filtre enregistré', () => {
  it('un filtre sur tous les projets mène à « Mes tickets » avec ses filtres et tous les avancements', () => {
    const block = homeFilterBlock({ projectId: null, query: { assignee: ['me'] } })
    renderWithProviders(
      <FilterBlock
        name={block.name}
        block={block}
        pending={false}
      />,
    )

    expect(screen.getByRole('link', { name: 'JAL-9' })).toHaveAttribute(
      'href',
      '/projets/p1/tickets/9',
    )
    expect(screen.getByRole('link', { name: 'Voir toute la liste « Urgents »' })).toHaveAttribute(
      'href',
      '/mes-tickets?vue=assigned&assignee=me&category=todo&category=in_progress&category=done',
    )
  })

  it("dit qu'il n'y a aucun ticket, qu'il attend l'enregistrement ou que le filtre ne se lit plus", () => {
    const { unmount } = renderWithProviders(
      <FilterBlock
        name="Urgents"
        block={homeFilterBlock({ total: 0, issues: [] })}
        pending={false}
      />,
    )
    expect(screen.getByText('Aucun ticket ne correspond à ce filtre.')).toBeInTheDocument()
    unmount()

    const pending = renderWithProviders(
      <FilterBlock
        name="Urgents"
        block={null}
        pending
      />,
    )
    expect(screen.getByText("Le contenu s'affiche après l'enregistrement.")).toBeInTheDocument()
    pending.unmount()

    renderWithProviders(
      <FilterBlock
        name="Urgents"
        block={null}
        pending={false}
      />,
    )
    expect(screen.getByText("Ce filtre n'est plus disponible.")).toBeInTheDocument()
  })
})
