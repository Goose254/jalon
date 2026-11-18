import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { DevelopmentSection } from '@/pages/projects/tickets/view/development/DevelopmentSection'
import type { TicketContext } from '@/pages/projects/tickets/view/view.types'
import type { Development } from '@/types/gitlab/gitlab.types'
import { DEVELOPMENT } from '@tests/utils/gitlabFixtures'
import { callsTo, mockApi, restoreApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const EMPTY: Development = { ...DEVELOPMENT, branches: [] }

const context = (edit: boolean): TicketContext =>
  ({
    project: { id: 'p1', key: 'ALP', permissions: [] },
    issue: { key: 'ALP-2', number: 2, title: 'Page de connexion' },
    access: { edit },
  }) as unknown as TicketContext

afterEach(restoreApi)

const render = (
  development: Development,
  edit = true,
  routes: Record<string, MockHandler> = {},
) => {
  const fetchMock = mockApi(routes)
  renderWithProviders(
    <DevelopmentSection
      context={context(edit)}
      development={development}
    />,
  )

  return fetchMock
}

describe('DevelopmentSection', () => {
  it("explique qu'une branche, un commit ou une merge request qui cite la clé apparaît ici", () => {
    render(EMPTY)

    expect(screen.getByText("Rien n'est encore lié à ce ticket")).toBeInTheDocument()
    expect(screen.getByText(/cite ALP-2 apparaît ici/)).toBeInTheDocument()
  })

  it('barre une branche supprimée et ne lie pas une adresse absente', () => {
    render({
      ...DEVELOPMENT,
      branches: [
        { ...DEVELOPMENT.branches[0]!, deleted: true },
        { ...DEVELOPMENT.branches[0]!, name: 'sans-adresse', webUrl: null },
      ],
    })

    expect(screen.getByRole('link', { name: 'alp-2-page' }).className).toMatch(/struck/)
    expect(screen.getByText('Supprimée')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'sans-adresse' })).toBeNull()
    expect(screen.getByText('sans-adresse')).toBeInTheDocument()
  })

  it('dit « 50 sur N » quand les commits sont tronqués, et seulement alors', () => {
    const commit = {
      linkId: 'l1',
      repository: 'equipe/portail',
      sha: '9f3c2ab41d0e7788',
      title: 'Un commit',
      authorName: 'Sam Durand',
      committedAt: '2026-11-15T08:00:00.000Z',
      webUrl: 'https://gitlab.example.com/c/9f3c2ab',
      branch: null,
    }
    const commits = Array.from({ length: 50 }, (_unused: unknown, index: number) => ({
      ...commit,
      sha: `${String(index).padStart(2, '0')}c2ab41d0e7788`,
    }))
    const { unmount } = renderWithProviders(
      <DevelopmentSection
        context={context(false)}
        development={{ ...EMPTY, commits, commitCount: 120 }}
      />,
    )

    expect(
      screen.getByRole('heading', { level: 3, name: 'Commits (50 sur 120)' }),
    ).toBeInTheDocument()
    unmount()

    renderWithProviders(
      <DevelopmentSection
        context={context(false)}
        development={{ ...EMPTY, commits: [commit], commitCount: 1 }}
      />,
    )
    expect(screen.getByRole('heading', { level: 3, name: 'Commit (1)' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '9f3c2ab' })).toBeInTheDocument()
  })

  it("n'offre aucune action sans le droit de modifier le ticket, ni sans dépôt actif", () => {
    const { unmount } = renderWithProviders(
      <DevelopmentSection
        context={context(false)}
        development={DEVELOPMENT}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Créer une branche' })).toBeNull()
    unmount()

    renderWithProviders(
      <DevelopmentSection
        context={context(true)}
        development={{
          ...DEVELOPMENT,
          links: [
            { id: 'l1', repository: 'equipe/portail', enabled: false, defaultBranch: 'main' },
          ],
        }}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Créer une branche' })).toBeNull()
  })

  it('bloque un nom de branche invalide au fil de la saisie, puis envoie le nom valide', async () => {
    const user = userEvent.setup()
    const fetchMock = render(DEVELOPMENT, true, {
      'POST /api/projects/p1/issues/2/development/branches': () => ({
        status: 201,
        body: {
          branch: { linkId: 'l1', repository: 'equipe/portail', name: 'alp-2-ok', webUrl: null },
        },
      }),
    })

    await user.click(screen.getByRole('button', { name: 'Créer une branche' }))
    const dialog = screen.getByRole('dialog', { name: 'Créer une branche' })
    const name = within(dialog).getByLabelText('Nom de la branche')
    expect(name).toHaveValue('alp-2-page-de-connexion')

    await user.clear(name)
    await user.type(name, 'mauvais nom')
    expect(within(dialog).getByText(/Nom invalide/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Créer la branche' }))
    expect(callsTo(fetchMock, 'POST /api/projects/p1/issues/2/development/branches')).toHaveLength(
      0,
    )

    await user.clear(name)
    await user.type(name, 'alp-2-ok')
    expect(within(dialog).queryByText(/Nom invalide/)).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Créer la branche' }))

    expect(
      await within(dialog).findByText('La branche a été créée sur GitLab.'),
    ).toBeInTheDocument()
    expect(within(dialog).getByText('alp-2-ok')).toBeInTheDocument()
    await waitFor(() =>
      expect(
        callsTo(fetchMock, 'POST /api/projects/p1/issues/2/development/branches'),
      ).toHaveLength(1),
    )
  })

  it("explique qu'une branche du même nom existe", async () => {
    const user = userEvent.setup()
    render(DEVELOPMENT, true, {
      'POST /api/projects/p1/issues/2/development/branches': () => ({
        status: 409,
        body: { reason: 'branch_exists' },
      }),
    })

    await user.click(screen.getByRole('button', { name: 'Créer une branche' }))
    const dialog = screen.getByRole('dialog', { name: 'Créer une branche' })
    await user.click(within(dialog).getByRole('button', { name: 'Créer la branche' }))

    expect(await within(dialog).findByText(/Une branche de ce nom existe déjà/)).toBeInTheDocument()
  })

  it('crée une merge request depuis une branche du ticket, titre prérempli', async () => {
    const user = userEvent.setup()
    const fetchMock = render(DEVELOPMENT, true, {
      'POST /api/projects/p1/issues/2/development/merge-requests': () => ({
        status: 201,
        body: {
          mergeRequest: {
            linkId: 'l1',
            repository: 'equipe/portail',
            iid: 9,
            title: 'ALP-2 Page de connexion',
            state: 'opened',
            sourceBranch: 'alp-2-page',
            targetBranch: 'main',
            webUrl: 'https://gitlab.example.com/m/9',
          },
        },
      }),
    })

    await user.click(screen.getByRole('button', { name: 'Créer une merge request' }))
    const dialog = screen.getByRole('dialog', { name: 'Créer une merge request' })
    expect(within(dialog).getByLabelText('Titre')).toHaveValue('ALP-2 Page de connexion')
    await user.click(within(dialog).getByRole('button', { name: 'Créer la merge request' }))
    expect(within(dialog).getByText('Choisissez la branche à fusionner.')).toBeInTheDocument()

    await user.selectOptions(within(dialog).getByLabelText('Branche source'), 'alp-2-page')
    await user.click(within(dialog).getByRole('button', { name: 'Créer la merge request' }))

    expect(
      await within(dialog).findByRole('link', { name: '!9 ALP-2 Page de connexion' }),
    ).toHaveAttribute('href', 'https://gitlab.example.com/m/9')
    const post = (fetchMock.mock.calls as [string, RequestInit][]).find(
      ([, init]) => init?.method === 'POST',
    )
    expect(JSON.parse(post![1].body as string)).toEqual({
      linkId: 'l1',
      sourceBranch: 'alp-2-page',
      title: 'ALP-2 Page de connexion',
    })
  })

  it('préremplit le départ de la branche avec la branche par défaut, et ne l envoie que modifié', async () => {
    const user = userEvent.setup()
    const fetchMock = render(DEVELOPMENT, true, {
      'POST /api/projects/p1/issues/2/development/branches': () => ({
        status: 201,
        body: { branch: { linkId: 'l1', repository: 'equipe/portail', name: 'x', webUrl: null } },
      }),
    })

    await user.click(screen.getByRole('button', { name: 'Créer une branche' }))
    const dialog = screen.getByRole('dialog', { name: 'Créer une branche' })
    const ref = within(dialog).getByLabelText('Branche de départ')
    expect(ref).toHaveValue('main')
    await user.click(within(dialog).getByRole('button', { name: 'Créer la branche' }))
    await waitFor(() =>
      expect(
        callsTo(fetchMock, 'POST /api/projects/p1/issues/2/development/branches'),
      ).toHaveLength(1),
    )
    const first = (fetchMock.mock.calls as [string, RequestInit][]).find(
      ([, init]) => init?.method === 'POST',
    )
    expect(JSON.parse(first![1].body as string)).not.toHaveProperty('ref')
  })

  it('envoie le départ de la branche quand il diffère de la branche par défaut', async () => {
    const user = userEvent.setup()
    const fetchMock = render(DEVELOPMENT, true, {
      'POST /api/projects/p1/issues/2/development/branches': () => ({
        status: 201,
        body: { branch: { linkId: 'l1', repository: 'equipe/portail', name: 'x', webUrl: null } },
      }),
    })

    await user.click(screen.getByRole('button', { name: 'Créer une branche' }))
    const dialog = screen.getByRole('dialog', { name: 'Créer une branche' })
    const ref = within(dialog).getByLabelText('Branche de départ')
    await user.clear(ref)
    await user.type(ref, 'develop')
    await user.click(within(dialog).getByRole('button', { name: 'Créer la branche' }))
    await waitFor(() =>
      expect(
        callsTo(fetchMock, 'POST /api/projects/p1/issues/2/development/branches'),
      ).toHaveLength(1),
    )
    const post = (fetchMock.mock.calls as [string, RequestInit][]).find(
      ([, init]) => init?.method === 'POST',
    )
    expect(JSON.parse(post![1].body as string)).toMatchObject({ ref: 'develop' })
  })

  it('préremplit la cible de la merge request avec la branche par défaut', async () => {
    const user = userEvent.setup()
    render(DEVELOPMENT)

    await user.click(screen.getByRole('button', { name: 'Créer une merge request' }))
    const dialog = screen.getByRole('dialog', { name: 'Créer une merge request' })

    expect(within(dialog).getByLabelText('Branche cible')).toHaveValue('main')
  })
})
