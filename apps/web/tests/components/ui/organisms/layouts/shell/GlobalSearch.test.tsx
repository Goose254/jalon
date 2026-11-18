import { Route, Routes } from 'react-router'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { GlobalSearch } from '@/components/ui/organisms/layouts/shell/search/GlobalSearch'
import { callsTo, mockApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const HITS = [
  {
    key: 'ALP-4',
    number: 4,
    projectId: 'p1',
    title: 'Page de connexion',
    titleMatches: [{ start: 8, end: 17 }],
    status: { name: 'En cours', category: 'in_progress' },
    excerpt: { text: 'La <b>connexion</b> échoue', matches: [{ start: 9, end: 18 }] },
  },
  {
    key: 'ALP-9',
    number: 9,
    projectId: 'p1',
    title: 'Connexion lente',
    titleMatches: [{ start: 0, end: 9 }],
    status: { name: 'À faire', category: 'todo' },
    excerpt: null,
  },
]

const renderSearch = (
  routes: Record<string, MockHandler>,
  route: string = '/',
): ReturnType<typeof mockApi> => {
  const fetchMock = mockApi(routes)
  renderWithProviders(
    <Routes>
      <Route
        path="*"
        element={
          <>
            <GlobalSearch />
            <button type="button">Autre</button>
          </>
        }
      />
      <Route
        path="/projets/:projectId/tickets/:number"
        element={<p>Fiche du ticket</p>}
      />
      <Route
        path="/t/:key"
        element={<p>Lien court</p>}
      />
    </Routes>,
    route,
  )

  return fetchMock
}

const field = (): HTMLElement =>
  screen.getByRole('combobox', { name: 'Rechercher dans les tickets et les pages' })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('GlobalSearch', () => {
  it("n'appelle rien sous deux caractères, puis cherche après une pause avec les passages en mark", async () => {
    const fetchMock = renderSearch({ 'GET /api/search': () => ({ body: { results: HITS } }) })

    await userEvent.type(field(), 'c')
    expect(callsTo(fetchMock, 'GET /api/search')).toHaveLength(0)

    await userEvent.type(field(), 'on')
    const options = await screen.findAllByRole('option')

    expect(options).toHaveLength(2)
    expect(callsTo(fetchMock, 'GET /api/search')).toHaveLength(1)
    expect(options[0]?.querySelector('mark')).toHaveTextContent('connexion')
    expect(options[0]?.textContent).toContain('En cours')
    // Le balisage des données reste du texte.
    expect(options[0]?.querySelector('b')).toBeNull()
    expect(options[0]?.textContent).toContain('<b>')
  })

  it("une frappe rapide ne part qu'une fois", async () => {
    const fetchMock = renderSearch({ 'GET /api/search': () => ({ body: { results: HITS } }) })

    await userEvent.type(field(), 'connexion')
    await screen.findAllByRole('option')

    expect(callsTo(fetchMock, 'GET /api/search')).toHaveLength(1)
    expect(callsTo(fetchMock, 'GET /api/search')[0]?.searchParams.get('q')).toBe('connexion')
  })

  it('suit les flèches avec aria-activedescendant puis ouvre le ticket sur Entrée', async () => {
    renderSearch({ 'GET /api/search': () => ({ body: { results: HITS } }) })

    await userEvent.type(field(), 'conn')
    const options = await screen.findAllByRole('option')
    expect(field()).toHaveAttribute('aria-activedescendant', options[0]?.id)

    await userEvent.keyboard('{ArrowDown}')
    expect(field()).toHaveAttribute('aria-activedescendant', options[1]?.id)
    expect(options[1]).toHaveAttribute('aria-selected', 'true')

    await userEvent.keyboard('{Enter}')
    expect(await screen.findByText('Fiche du ticket')).toBeInTheDocument()
  })

  it('Entrée sur une clé de ticket qui existe ouvre ce ticket, sans choisir le premier résultat', async () => {
    renderSearch({
      'GET /api/search': () => ({ body: { results: [HITS[1], HITS[0]] } }),
    })

    await userEvent.type(field(), 'alp-4')
    await screen.findAllByRole('option')
    await userEvent.keyboard('{Enter}')

    expect(await screen.findByText('Fiche du ticket')).toBeInTheDocument()
  })

  it('Entrée sur une clé absente des résultats passe par le lien court', async () => {
    renderSearch({ 'GET /api/search': () => ({ body: { results: [] } }) })

    await userEvent.type(field(), 'ALP-77{Enter}')

    expect(await screen.findByText('Lien court')).toBeInTheDocument()
  })

  it('la touche / donne le focus à la recherche hors d un champ, pas dans un champ', async () => {
    renderSearch({ 'GET /api/search': () => ({ body: { results: [] } }) })

    await userEvent.keyboard('/')
    expect(field()).toHaveFocus()

    await userEvent.click(screen.getByRole('button', { name: 'Autre' }))
    expect(field()).not.toHaveFocus()
  })

  it('Échap ferme la liste', async () => {
    renderSearch({ 'GET /api/search': () => ({ body: { results: HITS } }) })

    await userEvent.type(field(), 'conn')
    await screen.findAllByRole('option')
    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('option')).not.toBeInTheDocument())
    expect(field()).toHaveAttribute('aria-expanded', 'false')
  })

  it('propose la portée du projet dans un projet et la transmet', async () => {
    const fetchMock = renderSearch(
      { 'GET /api/search': () => ({ body: { results: HITS } }) },
      '/projets/p1/tickets',
    )

    await userEvent.type(field(), 'conn')
    await userEvent.click(
      await screen.findByRole('checkbox', { name: 'Rechercher dans ce projet seulement' }),
    )

    await waitFor(() =>
      expect(
        callsTo(fetchMock, 'GET /api/search').some(
          (url) => url.searchParams.get('project') === 'p1',
        ),
      ).toBe(true),
    )
  })

  it('dit quand rien ne correspond et quand la recherche échoue', async () => {
    renderSearch({ 'GET /api/search': () => ({ body: { results: [] } }) })
    await userEvent.type(field(), 'zzz')
    expect(await screen.findByText('Aucun résultat ne correspond.')).toBeInTheDocument()
  })

  it('annonce une recherche en échec', async () => {
    renderSearch({ 'GET /api/search': () => ({ status: 500 }) })
    await userEvent.type(field(), 'zzz')
    expect(await screen.findByText('La recherche a échoué. Réessayez.')).toBeInTheDocument()
  })
})
