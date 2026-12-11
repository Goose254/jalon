import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { TimeSection } from '@/pages/projects/tickets/view/time/TimeSection'
import {
  entry,
  TIME_PATH,
  ticketTime,
  timeContext,
} from '@tests/pages/projects/tickets/time/timeFixtures'
import { callsTo, mockApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

// Voir TimeSide.test.tsx : la zone de note écoute le chargement des polices.
beforeEach(() => {
  vi.unstubAllGlobals()
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
  })
})

describe('onglet « Temps »', () => {
  it('liste les saisies de chacun pour qui voit tout le temps', async () => {
    mockApi({
      [`GET ${TIME_PATH}`]: () => ({
        body: ticketTime({
          entries: [
            entry(),
            entry({
              id: 'w2',
              author: { id: 'u2', displayName: 'Sam Durand' },
              minutes: 30,
              editable: false,
            }),
          ],
        }),
      }),
    })
    renderWithProviders(
      <TimeSection context={timeContext(['issue.time.log', 'project.time.report'])} />,
    )

    const list = await screen.findByRole('list', { name: 'Saisies de temps' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getByText('Sam Durand')).toBeVisible()
    expect(screen.getAllByRole('button', { name: /Modifier la saisie/ })).toHaveLength(1)
    expect(screen.queryByText(/Seules vos saisies/)).toBeNull()
  })

  it('dit quand la liste ne montre que les saisies de la personne', async () => {
    mockApi({ [`GET ${TIME_PATH}`]: () => ({ body: ticketTime({ scope: 'own', entries: [] }) }) })
    renderWithProviders(<TimeSection context={timeContext(['issue.time.log'])} />)

    expect(
      await screen.findByText(
        'Seules vos saisies sont listées ; les sommes comptent le temps de tous.',
      ),
    ).toBeVisible()
    expect(screen.getByText("Vous n'avez saisi aucun temps sur ce ticket.")).toBeVisible()
  })

  it('supprime après confirmation et remet le focus sur la liste', async () => {
    let deleted = false
    const fetchMock = mockApi({
      [`GET ${TIME_PATH}`]: () => ({ body: ticketTime(deleted ? { entries: [] } : {}) }),
      [`DELETE ${TIME_PATH}/entries/w1`]: () => {
        deleted = true

        return { status: 204 }
      },
    })
    renderWithProviders(<TimeSection context={timeContext(['issue.time.log'])} />)

    await userEvent.click(await screen.findByRole('button', { name: /Supprimer la saisie/ }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Supprimer cette saisie ?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))

    await waitFor(() =>
      expect(callsTo(fetchMock, `DELETE ${TIME_PATH}/entries/w1`)).toHaveLength(1),
    )
    await waitFor(() => expect(document.activeElement?.getAttribute('tabindex')).toBe('-1'))
  })

  it("modifie une saisie avec ses valeurs de départ et dit le refus d'une saisie trop ancienne", async () => {
    mockApi({
      [`GET ${TIME_PATH}`]: () => ({ body: ticketTime() }),
      [`PATCH ${TIME_PATH}/entries/w1`]: () => ({
        status: 409,
        body: { reason: 'time_entry_locked' },
      }),
    })
    renderWithProviders(<TimeSection context={timeContext(['issue.time.log'])} />)

    await userEvent.click(await screen.findByRole('button', { name: /Modifier la saisie/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Modifier la saisie' })
    expect(within(dialog).getByLabelText('Durée')).toHaveValue('1 h 30')
    expect(within(dialog).getByLabelText('Note')).toHaveValue('Revue du code')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    expect(await within(dialog).findByText(/Cette saisie est trop ancienne/)).toBeVisible()
  })
})
