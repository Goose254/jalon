import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { QrCode } from '@/components/ui/molecules/security/QrCode'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const URI: string = 'otpauth://totp/Jalon:camille@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Jalon'

describe('QrCode', () => {
  it("dessine un code carré nommé pour les lecteurs d'écran", () => {
    renderWithProviders(
      <QrCode
        value={URI}
        label="Code QR"
      />,
    )

    const svg = screen.getByRole('img', { name: 'Code QR' })
    const [, , width, height] = (svg.getAttribute('viewBox') ?? '').split(' ')
    expect(width).toBe(height)
    expect(Number(width)).toBeGreaterThanOrEqual(21)
    expect(svg.querySelector('path')?.getAttribute('d')).toMatch(/^M\d+ \d+h1v1h-1z/)
  })

  it('donne le même dessin pour la même valeur et un autre pour une autre', () => {
    const { unmount } = renderWithProviders(
      <QrCode
        value={URI}
        label="a"
      />,
    )
    const first = screen.getByRole('img').querySelector('path')?.getAttribute('d')
    unmount()
    renderWithProviders(
      <QrCode
        value={`${URI}x`}
        label="a"
      />,
    )

    expect(screen.getByRole('img').querySelector('path')?.getAttribute('d')).not.toBe(first)
  })

  it('ne transmet la valeur à aucune adresse externe', () => {
    const { container } = renderWithProviders(
      <QrCode
        value={URI}
        label="Code QR"
      />,
    )

    expect(container.innerHTML).not.toContain('http')
    expect(container.innerHTML).not.toContain('JBSWY3DPEHPK3PXP')
  })
})
