import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { NotificationsCard } from '@/pages/account/notifications/NotificationsCard'
import { mockAuthApi } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('NotificationsCard', () => {
  it('montre les deux interrupteurs et enregistre un changement aussitôt', async () => {
    const { sent } = mockAuthApi({
      'GET /api/account/notifications': { body: { emailOnAssignment: true, emailOnMention: true } },
      'PATCH /api/account/notifications': {
        body: { emailOnAssignment: true, emailOnMention: false },
      },
    })
    renderWithProviders(<NotificationsCard />)

    const mention = await screen.findByRole('switch', { name: 'Un courriel quand on me mentionne' })
    expect(
      screen.getByRole('switch', { name: "Un courriel quand un ticket m'est assigné" }),
    ).toBeChecked()
    expect(mention).toBeChecked()

    await userEvent.click(mention)

    expect(await screen.findByText('Préférence enregistrée.')).toBeInTheDocument()
    expect(sent['PATCH /api/account/notifications']).toEqual([{ emailOnMention: false }])
    expect(
      screen.getByRole('switch', { name: 'Un courriel quand on me mentionne' }),
    ).not.toBeChecked()
  })

  it("explique l'échec d'un enregistrement et revient à la valeur du serveur", async () => {
    mockAuthApi({
      'GET /api/account/notifications': { body: { emailOnAssignment: true, emailOnMention: true } },
      'PATCH /api/account/notifications': { status: 500, body: {} },
    })
    renderWithProviders(<NotificationsCard />)

    await userEvent.click(
      await screen.findByRole('switch', { name: "Un courriel quand un ticket m'est assigné" }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent("n'a pas pu être enregistrée")
    expect(
      screen.getByRole('switch', { name: "Un courriel quand un ticket m'est assigné" }),
    ).toBeChecked()
  })

  it('propose de réessayer quand les préférences ne se chargent pas', async () => {
    mockAuthApi({ 'GET /api/account/notifications': { status: 500, body: {} } })
    renderWithProviders(<NotificationsCard />)

    expect(await screen.findByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
  })
})
