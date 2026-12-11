import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TimeSide } from '@/pages/projects/tickets/view/time/TimeSide'
import { TIME_PATH, ticketTime, timeContext } from '@tests/pages/projects/tickets/time/timeFixtures'
import { callsTo, mockApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

// La zone de note grandit avec son texte et écoute le chargement des polices, absent de jsdom ; le bouchon reste
// posé après le test, le démontage de la boîte l'utilise encore.
beforeEach(() => {
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const renderSide = (permissions: string[], edit = false): void => {
  renderWithProviders(
    <dl>
      <TimeSide context={timeContext(permissions, edit)} />
    </dl>,
  )
}

describe('temps dans la colonne latérale', () => {
  it("montre l'estimation, le temps passé et le reste en toutes lettres", async () => {
    const fetchMock = mockApi({ [`GET ${TIME_PATH}`]: () => ({ body: ticketTime() }) })
    renderSide(['issue.time.log'])

    expect(await screen.findByText('1 h 30 sur 2 h')).toBeVisible()
    expect(screen.getByText('Reste 30 min')).toBeVisible()
    expect(screen.getByText('2 h')).toBeVisible()
    expect(callsTo(fetchMock, `GET ${TIME_PATH}`)).toHaveLength(1)
  })

  it('dit le dépassement en texte, pas seulement en couleur', async () => {
    mockApi({
      [`GET ${TIME_PATH}`]: () => ({
        body: ticketTime({ own: { estimateMinutes: 60, loggedMinutes: 90, remainingMinutes: 0 } }),
      }),
    })
    renderSide([])

    expect(await screen.findByText('Dépassement de 30 min')).toBeVisible()
  })

  it('ajoute la somme des sous-tâches sous le temps du ticket', async () => {
    mockApi({
      [`GET ${TIME_PATH}`]: () => ({
        body: ticketTime({
          subtasks: { estimateMinutes: 60, loggedMinutes: 45, remainingMinutes: 15, count: 2 },
          total: { estimateMinutes: 180, loggedMinutes: 135, remainingMinutes: 45 },
        }),
      }),
    })
    renderSide([])

    expect(await screen.findByText('Avec les sous-tâches : 2 h 15 sur 3 h')).toBeVisible()
  })

  it('sans droit de saisie ni de modification, aucune action', async () => {
    mockApi({ [`GET ${TIME_PATH}`]: () => ({ body: ticketTime() }) })
    renderSide(['project.read'])

    await screen.findByText('1 h 30 sur 2 h')
    expect(screen.queryByRole('button', { name: 'Saisir du temps' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Modifier : Temps estimé' })).toBeNull()
  })

  it("saisit du temps au clavier et rend le focus au bouton d'ouverture", async () => {
    const fetchMock = mockApi({
      [`GET ${TIME_PATH}`]: () => ({ body: ticketTime() }),
      [`POST ${TIME_PATH}/entries`]: (_url, body) => ({
        status: 201,
        body: {
          ...(body as object),
          id: 'w2',
          author: null,
          createdAt: '',
          updatedAt: '',
          editable: true,
        },
      }),
    })
    renderSide(['issue.time.log'])
    const open = await screen.findByRole('button', { name: 'Saisir du temps' })

    await userEvent.click(open)
    const dialog = await screen.findByRole('dialog', { name: 'Saisir du temps' })
    await userEvent.type(within(dialog).getByLabelText('Durée'), '1,5h')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(callsTo(fetchMock, `POST ${TIME_PATH}/entries`)).toHaveLength(1))
    const sent = fetchMock.mock.calls.find(
      ([input, init]) => String(input).endsWith('/entries') && init?.method === 'POST',
    )
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({
      minutes: 90,
      workedOn: '2026-12-10',
      note: '',
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(open).toHaveFocus())
  })

  it('refuse une durée en jours sans appeler le serveur', async () => {
    const fetchMock = mockApi({ [`GET ${TIME_PATH}`]: () => ({ body: ticketTime() }) })
    renderSide(['issue.time.log'])

    await userEvent.click(await screen.findByRole('button', { name: 'Saisir du temps' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Pas d'unité jour/)).toBeVisible()
    await userEvent.type(within(dialog).getByLabelText('Durée'), '2j')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    expect(
      await within(dialog).findByText('Durée illisible : écrire par exemple 1h30 ou 90m.'),
    ).toBeVisible()
    expect(callsTo(fetchMock, `POST ${TIME_PATH}/entries`)).toHaveLength(0)
  })

  it("modifie l'estimation sur place", async () => {
    const fetchMock = mockApi({
      [`GET ${TIME_PATH}`]: () => ({ body: ticketTime() }),
      [`PUT ${TIME_PATH}/estimate`]: () => ({ body: ticketTime() }),
    })
    renderSide([], true)

    await userEvent.click(await screen.findByRole('button', { name: 'Modifier : Temps estimé' }))
    const field = screen.getByLabelText('Temps estimé')
    await userEvent.clear(field)
    await userEvent.type(field, '4h{Enter}')

    await waitFor(() => expect(callsTo(fetchMock, `PUT ${TIME_PATH}/estimate`)).toHaveLength(1))
    const sent = fetchMock.mock.calls.find(([input]) => String(input).endsWith('/estimate'))
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ minutes: 240 })
  })
})
