import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ExternalLink } from '@/components/ui/atoms/links/ExternalLink'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('ExternalLink', () => {
  it("s'ouvre dans un nouvel onglet sans transmettre la page d'origine", () => {
    renderWithProviders(<ExternalLink href="https://gitlab.example.com/a">Dépôt</ExternalLink>)

    const link = screen.getByRole('link', { name: 'Dépôt' })
    expect(link).toHaveAttribute('href', 'https://gitlab.example.com/a')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('reste du texte sans adresse', () => {
    renderWithProviders(<ExternalLink href={null}>Dépôt</ExternalLink>)

    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('Dépôt')).toBeInTheDocument()
  })

  it.each(['javascript:alert(1)', 'data:text/html,x', '/chemin/relatif', 'ftp://example.com'])(
    "ne fait jamais un lien d'une adresse qui n'est pas en http ou https : %s",
    (href: string) => {
      renderWithProviders(<ExternalLink href={href}>Texte</ExternalLink>)

      expect(screen.queryByRole('link')).toBeNull()
    },
  )

  it('barre le texte pour un élément supprimé et le passe en chasse fixe', () => {
    renderWithProviders(
      <ExternalLink
        href="https://gitlab.example.com/b"
        struck
        mono
      >
        branche
      </ExternalLink>,
    )

    const link = screen.getByRole('link', { name: 'branche' })
    expect(link.className).toMatch(/struck/)
    expect(link.className).toMatch(/mono/)
  })
})
