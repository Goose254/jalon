import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { DestinationsSection } from '@/pages/admin/integrations/DestinationsSection'
import { callsTo, mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const BASE = '/api/admin/integrations/webhook-destinations'
const LIST = {
  destinations: [{ id: 'd1', host: 'hooks.example.com', createdAt: '2026-10-01T09:00:00.000Z' }],
}

afterEach(restoreApi)

describe('DestinationsSection', () => {
  it("liste les hôtes autorisés et dit que les webhooks ne peuvent appeler qu'eux", async () => {
    mockApi({ [`GET ${BASE}`]: () => ({ body: LIST }) })
    renderWithProviders(<DestinationsSection />)

    const table = await screen.findByRole('table', { name: 'Destinations autorisées des webhooks' })
    expect(within(table).getByText('hooks.example.com')).toBeInTheDocument()
    expect(screen.getByText(/ne peuvent appeler que les hôtes listés ici/)).toBeInTheDocument()
  })

  it("envoie l'hôte saisi et explique un refus 409", async () => {
    const fetchMock = mockApi({
      [`GET ${BASE}`]: () => ({ body: LIST }),
      [`POST ${BASE}`]: () => ({ status: 409, body: { reason: 'destination_exists' } }),
    })
    renderWithProviders(<DestinationsSection />)
    await screen.findByRole('table')

    await userEvent.click(screen.getByRole('button', { name: 'Ajouter une destination' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ajouter une destination' })
    await userEvent.type(within(dialog).getByLabelText('Hôte'), 'hooks.example.com')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ajouter' }))

    expect(
      await within(dialog).findByText(/déjà dans la liste des destinations/),
    ).toBeInTheDocument()
    expect(callsTo(fetchMock, `POST ${BASE}`)).toHaveLength(1)
  })

  it('annonce la désactivation des webhooks puis leur nombre', async () => {
    mockApi({
      [`GET ${BASE}`]: () => ({ body: LIST }),
      [`DELETE ${BASE}/d1`]: () => ({ body: { disabledWebhooks: 3 } }),
    })
    renderWithProviders(<DestinationsSection />)
    await screen.findByRole('table')

    await userEvent.click(
      screen.getByRole('button', { name: 'Retirer la destination hooks.example.com' }),
    )
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/seront désactivés/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Retirer la destination' }))

    expect(
      await within(dialog).findByText('Destination retirée. 3 webhooks ont été désactivés.'),
    ).toBeInTheDocument()
  })
})
