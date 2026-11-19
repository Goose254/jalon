import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { IconButton } from '@/components/ui/atoms/buttons/IconButton'

describe('IconButton', () => {
  it('se nomme par son libellé et appelle le clic', async () => {
    const onClick = vi.fn()
    render(
      <IconButton
        label="Mode concentration"
        onClick={onClick}
      >
        <svg />
      </IconButton>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Mode concentration' }))

    expect(onClick).toHaveBeenCalledOnce()
    expect(screen.getByRole('button')).not.toHaveAttribute('aria-pressed')
  })

  it("dit son état quand c'est une bascule", () => {
    render(
      <IconButton
        label="Favori"
        pressed
        onClick={vi.fn()}
      >
        <svg />
      </IconButton>,
    )

    expect(screen.getByRole('button', { name: 'Favori' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('ne répond pas quand il est désactivé', async () => {
    const onClick = vi.fn()
    render(
      <IconButton
        label="Favori"
        disabled
        onClick={onClick}
      >
        <svg />
      </IconButton>,
    )

    await userEvent.click(screen.getByRole('button'))

    expect(onClick).not.toHaveBeenCalled()
  })
})
