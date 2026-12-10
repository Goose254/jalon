import { DEFAULT_HOME_LAYOUT } from '@jalon/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { HomePage } from '@/pages/home/HomePage'
import { mockAuthApi, type FakeRoute } from '@tests/utils/authApi'
import { emptyHome, homeFilterBlock } from '@tests/utils/homeFixtures'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const SAVED_FILTERS: FakeRoute = {
  body: {
    filters: [
      {
        id: '00000000-0000-7000-8000-000000000002',
        name: 'Mes bugs',
        projectId: null,
        query: { type: ['t1'] },
        shared: false,
        owner: { id: 'u1', displayName: 'Camille Laurent' },
        mine: true,
        createdAt: '2026-12-01T09:00:00.000Z',
        updatedAt: '2026-12-01T09:00:00.000Z',
      },
    ],
  },
}

afterEach(() => {
  vi.unstubAllGlobals()
})

const headings = (): string[] =>
  screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent ?? '')

const startCustomising = async (): Promise<ReturnType<typeof userEvent.setup>> => {
  const user = userEvent.setup()
  renderWithProviders(<HomePage />)
  await user.click(await screen.findByRole('button', { name: 'Personnaliser' }))

  return user
}

describe('accueil configurable', () => {
  it("sans disposition enregistrée, montre les blocs d'origine dans leur ordre", async () => {
    mockAuthApi({ 'GET /api/home': { body: emptyHome() } })
    renderWithProviders(<HomePage />)

    expect(await screen.findByRole('heading', { name: "Ce qui m'est assigné" })).toBeInTheDocument()
    expect(headings()).toEqual([
      "Ce qui m'est assigné",
      'Activité de mes projets',
      'Mentions et assignations',
      'Suivis qui ont changé',
      'Sprints actifs',
      'Pages',
      'Consultés récemment',
    ])
  })

  it('déplace un bloc aux boutons, garde le focus sur le contrôle, annonce la place et enregistre', async () => {
    const { sent } = mockAuthApi({
      'GET /api/home': { body: emptyHome() },
      'PUT /api/home/layout': { status: 204 },
    })
    const user = await startCustomising()

    const down = screen.getByRole('button', { name: "Descendre le bloc Ce qui m'est assigné" })
    await user.click(down)

    // Arrivé en bas de sa colonne, « Descendre » ne s'applique plus : le cadre du bloc garde le focus.
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-block', 'assigned'))
    await user.click(
      screen.getByRole('button', { name: 'Descendre le bloc Suivis qui ont changé' }),
    )
    await waitFor(() =>
      expect(document.activeElement).toHaveAccessibleName(
        'Descendre le bloc Suivis qui ont changé',
      ),
    )
    expect(
      screen.getByText('Bloc Suivis qui ont changé déplacé : colonne 2, position 3 sur 5.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Masquer le bloc Sprints actifs' }))
    await user.click(screen.getByRole('button', { name: 'Terminer' }))

    await waitFor(() => expect(sent['PUT /api/home/layout']).toHaveLength(1))
    expect(sent['PUT /api/home/layout']?.[0]).toEqual({
      layout: {
        v: 1,
        columns: [
          [{ type: 'activity' }, { type: 'assigned' }],
          [{ type: 'notifications' }, { type: 'watched' }, { type: 'pages' }, { type: 'recents' }],
        ],
      },
    })
    expect(await screen.findByRole('button', { name: 'Personnaliser' })).toBeInTheDocument()
  })

  it('ajoute les échéances et un filtre enregistré depuis « Ajouter un bloc »', async () => {
    const { sent } = mockAuthApi({
      'GET /api/home': { body: emptyHome() },
      'GET /api/filters': SAVED_FILTERS,
      'PUT /api/home/layout': { status: 204 },
    })
    const user = await startCustomising()

    await user.click(screen.getByRole('button', { name: 'Ajouter un bloc' }))
    const items = await screen.findAllByRole('menuitem')
    expect(items[0]).toHaveTextContent('Échéances')
    await user.click(items[0] as HTMLElement)
    await user.click(screen.getByRole('button', { name: 'Ajouter un bloc' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Mes bugs' }))

    expect(screen.getByRole('group', { name: 'Bloc Mes bugs' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Terminer' }))

    await waitFor(() => expect(sent['PUT /api/home/layout']).toHaveLength(1))
    expect(sent['PUT /api/home/layout']?.[0]).toMatchObject({
      layout: {
        columns: [
          [
            { type: 'filter', filterId: '00000000-0000-7000-8000-000000000002' },
            { type: 'due' },
            { type: 'assigned' },
            { type: 'activity' },
          ],
          DEFAULT_HOME_LAYOUT.columns[1],
        ],
      },
    })
  })

  it('« Annuler » abandonne le brouillon, « Rétablir » enregistre la disposition par défaut', async () => {
    const customised = emptyHome({
      customised: true,
      layout: { v: 1, columns: [[{ type: 'recents' }], [{ type: 'assigned' }]] },
    })
    const { sent } = mockAuthApi({
      'GET /api/home': { body: customised },
      'PUT /api/home/layout': { status: 204 },
    })
    const user = await startCustomising()

    await user.click(screen.getByRole('button', { name: 'Masquer le bloc Consultés récemment' }))
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(headings()).toEqual(['Consultés récemment', "Ce qui m'est assigné"])

    await user.click(screen.getByRole('button', { name: 'Personnaliser' }))
    await user.click(screen.getByRole('button', { name: 'Rétablir la disposition par défaut' }))
    await user.click(screen.getByRole('button', { name: 'Terminer' }))

    await waitFor(() => expect(sent['PUT /api/home/layout']).toEqual([{ layout: null }]))
  })

  it("un échec de l'enregistrement garde le mode personnaliser et le dit", async () => {
    mockAuthApi({
      'GET /api/home': { body: emptyHome() },
      'PUT /api/home/layout': { status: 500, body: {} },
    })
    const user = await startCustomising()

    await user.click(screen.getByRole('button', { name: 'Masquer le bloc Pages' }))
    await user.click(screen.getByRole('button', { name: 'Terminer' }))

    expect(
      await screen.findByText(/La disposition n'a pas pu être enregistrée/),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Terminer' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Bloc Pages' })).not.toBeInTheDocument()
  })

  it('sert un bloc de filtre enregistré avec son nom, son total et le lien vers sa liste', async () => {
    const block = homeFilterBlock()
    mockAuthApi({
      'GET /api/home': {
        body: emptyHome({
          layout: { v: 1, columns: [[{ type: 'filter', filterId: block.id }], []] },
          customised: true,
          filters: [block],
        }),
      },
    })
    renderWithProviders(<HomePage />)

    const card = (await screen.findByRole('heading', { name: 'Urgents' })).closest('section')
    expect(card).not.toBeNull()
    expect(within(card as HTMLElement).getByText('7')).toBeInTheDocument()
    expect(within(card as HTMLElement).getByRole('link', { name: 'JAL-9' })).toBeInTheDocument()
    expect(
      within(card as HTMLElement).getByRole('link', { name: 'Voir toute la liste « Urgents »' }),
    ).toHaveAttribute('href', '/projets/p1/tickets?priority=high')
  })
})
