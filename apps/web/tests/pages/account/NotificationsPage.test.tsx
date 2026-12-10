import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { NotificationsPage } from '@/pages/account/notifications/NotificationsPage'
import { mockAuthApi } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(() => {
  vi.unstubAllGlobals()
})

const PREFERENCES = {
  kinds: {
    assigned: { inApp: true, email: true },
    mentioned: { inApp: true, email: true },
    comment: { inApp: true, email: false },
    status_changed: { inApp: true, email: false },
    page_mentioned: { inApp: true, email: true },
    automation: { inApp: true, email: true },
  },
  digest: false,
}

const kind = (name: string): HTMLElement => screen.getByRole('group', { name })

describe('NotificationsPage', () => {
  it('montre un réglage par événement, application et courriel, et enregistre un changement aussitôt', async () => {
    const { sent } = mockAuthApi({
      'GET /api/account/notifications': { body: PREFERENCES },
      'PATCH /api/account/notifications': {
        body: {
          ...PREFERENCES,
          kinds: { ...PREFERENCES.kinds, comment: { inApp: true, email: true } },
        },
      },
    })
    renderWithProviders(<NotificationsPage />)

    const comment = await screen.findByRole('group', {
      name: "Un commentaire est ajouté à un ticket que j'observe",
    })
    expect(within(comment).getByRole('switch', { name: "Dans l'application" })).toBeChecked()
    expect(within(comment).getByRole('switch', { name: 'Par courriel' })).not.toBeChecked()
    expect(
      within(kind("Un ticket m'est assigné")).getByRole('switch', { name: 'Par courriel' }),
    ).toBeChecked()

    await userEvent.click(within(comment).getByRole('switch', { name: 'Par courriel' }))

    expect(await screen.findByText('Préférence enregistrée.')).toBeInTheDocument()
    expect(sent['PATCH /api/account/notifications']).toEqual([
      { kinds: { comment: { email: true } } },
    ])
  })

  it("active le résumé quotidien, qui dit son heure et ce qu'il ne fait pas", async () => {
    const { sent } = mockAuthApi({
      'GET /api/account/notifications': { body: PREFERENCES },
      'PATCH /api/account/notifications': { body: { ...PREFERENCES, digest: true } },
    })
    renderWithProviders(<NotificationsPage />)

    const digest = await screen.findByRole('switch', {
      name: 'Recevoir un résumé quotidien au lieu de courriels immédiats',
    })
    expect(screen.getByText(/à 8 h \(heure de l'instance\)/)).toBeInTheDocument()
    expect(screen.getByText(/jamais notifié de vos propres actions/)).toBeInTheDocument()
    expect(screen.getByText(/ne donne accès à rien de plus/)).toBeInTheDocument()

    await userEvent.click(digest)

    expect(await screen.findByText('Préférence enregistrée.')).toBeInTheDocument()
    expect(sent['PATCH /api/account/notifications']).toEqual([{ digest: true }])
  })

  it("explique l'échec d'un enregistrement et revient à la valeur du serveur", async () => {
    mockAuthApi({
      'GET /api/account/notifications': { body: PREFERENCES },
      'PATCH /api/account/notifications': { status: 500, body: {} },
    })
    renderWithProviders(<NotificationsPage />)

    const assigned = await screen.findByRole('group', { name: "Un ticket m'est assigné" })
    await userEvent.click(within(assigned).getByRole('switch', { name: "Dans l'application" }))

    expect(await screen.findByRole('alert')).toHaveTextContent("n'a pas pu être enregistrée")
    expect(within(assigned).getByRole('switch', { name: "Dans l'application" })).toBeChecked()
  })

  it('propose de réessayer quand les préférences ne se chargent pas', async () => {
    mockAuthApi({ 'GET /api/account/notifications': { status: 500, body: {} } })
    renderWithProviders(<NotificationsPage />)

    expect(await screen.findByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
  })
})
