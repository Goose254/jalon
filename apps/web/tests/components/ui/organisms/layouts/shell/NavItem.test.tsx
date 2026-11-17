import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { NavItem } from '@/components/ui/organisms/layouts/shell/NavItem'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('NavItem', () => {
  it('porte son propre fond et son propre jalon, décoratifs, hors du nom du lien', () => {
    renderWithProviders(
      <NavItem
        label="Mes tickets"
        icon="check"
        to="/mes-tickets"
      />,
      '/mes-tickets',
    )

    const link = screen.getByRole('link', { name: 'Mes tickets' })
    expect(link).toHaveAttribute('aria-current', 'page')
    const marks = link.querySelectorAll('span[aria-hidden="true"]')
    expect(marks).toHaveLength(2)
    marks.forEach((mark) => expect(mark).toBeEmptyDOMElement())
  })

  it("une entrée désactivée n'a ni fond ni jalon", () => {
    renderWithProviders(
      <NavItem
        label="Documents"
        icon="doc"
      />,
    )

    expect(screen.getByRole('button', { name: /Documents/ })).toBeDisabled()
    expect(document.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(0)
  })
})
