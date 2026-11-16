import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { AuthLayout } from '@/components/ui/organisms/layouts/AuthLayout'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('AuthLayout', () => {
  it("compose le panneau d'identité et le panneau de formulaire", () => {
    const { container } = renderWithProviders(
      <AuthLayout
        title="Connexion"
        lead="Accédez à votre espace."
        headline="Chaque projet avance de jalon en jalon."
        tagline="L'espace de travail de l'équipe."
      >
        <button type="button">Continuer</button>
      </AuthLayout>,
    )

    expect(screen.getByRole('img', { name: 'Jalon' })).toBeInTheDocument()
    expect(screen.getByRole('complementary')).toHaveTextContent(
      'Chaque projet avance de jalon en jalon.',
    )
    expect(screen.getByRole('complementary')).toHaveTextContent("L'espace de travail de l'équipe.")
    expect(screen.getByRole('main')).toContainElement(
      screen.getByRole('heading', { level: 1, name: 'Connexion' }),
    )
    expect(screen.getByText('Accédez à votre espace.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeInTheDocument()
    expect(container.querySelectorAll('use').length).toBeGreaterThan(0)
  })

  it("rappelle que l'accès se fait sur invitation", () => {
    renderWithProviders(
      <AuthLayout
        title="Connexion"
        headline="Accroche"
      >
        Formulaire
      </AuthLayout>,
    )

    expect(
      screen.getByText("L'accès à Jalon se fait sur invitation d'un administrateur."),
    ).toBeInTheDocument()
  })

  it('remplace le chemin de repères par le contenu latéral fourni', () => {
    const { container } = renderWithProviders(
      <AuthLayout
        title="Activation"
        headline="Activez votre compte."
        tagline="Ne s'affiche pas"
        aside={
          <ol>
            <li>Étape</li>
          </ol>
        }
      >
        Formulaire
      </AuthLayout>,
    )

    expect(screen.getByRole('listitem')).toHaveTextContent('Étape')
    expect(screen.queryByText("Ne s'affiche pas")).not.toBeInTheDocument()
    expect(container.querySelectorAll('use')).toHaveLength(0)
  })

  it('plante le piquet à la demande', () => {
    const { container } = renderWithProviders(
      <AuthLayout
        title="Connexion"
        headline="Accroche"
        plant
      >
        Formulaire
      </AuthLayout>,
    )

    expect(container.querySelector('.jl-plant')).toBeInTheDocument()
  })
})
