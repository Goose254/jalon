import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Wordmark } from '@/components/ui/atoms/brand/Wordmark'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('Wordmark', () => {
  it("se nomme Jalon pour les lecteurs d'écran et écrit un j sans point", () => {
    renderWithProviders(<Wordmark />)

    expect(screen.getByRole('img', { name: 'Jalon' }).textContent).toBe('\u0237alon')
  })

  it('prend la taille de texte demandée', () => {
    renderWithProviders(<Wordmark size={64} />)

    expect(screen.getByRole('img', { name: 'Jalon' }).style.fontSize).toBe('4rem')
  })
})
