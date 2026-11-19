import { Route, Routes } from 'react-router'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ProjectPage } from '@/pages/projects/ProjectPage'
import { ProjectGitlabTab } from '@/pages/projects/settings/gitlab/ProjectGitlabTab'
import { useAuthStore } from '@/store/useAuthStore'
import type { GitlabLink } from '@/types/gitlab/gitlab.types'
import { AUTOMATION, LINK } from '@tests/utils/gitlabFixtures'
import { callsTo, mockApi, restoreApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const PROJECT = {
  id: 'p1',
  key: 'ALP',
  name: 'Refonte du portail',
  description: '',
  category: null,
  lead: null,
  archivedAt: null,
  createdAt: '2026-04-02T09:00:00.000Z',
  sprintsEnabled: false,
  permissions: ['project.read', 'project.settings.manage', 'project.workflow.manage'],
}

const GITLAB = '/api/projects/p1/gitlab'
const MANUAL: GitlabLink = { ...LINK, webhook: false }
const CONNECTIONS = {
  connections: [{ id: 'k1', name: 'N', baseUrl: 'https://gitlab.example.com' }],
}

const render = (routes: Record<string, MockHandler>, links: GitlabLink[] = [LINK]) => {
  const fetchMock = mockApi({
    'GET /api/projects/p1': () => ({ body: PROJECT }),
    [`GET ${GITLAB}/links`]: () => ({ body: { links } }),
    [`GET ${GITLAB}/links/l1/health`]: () => ({
      body: { state: links[0]?.webhook === false ? 'no_webhook' : 'ok' },
    }),
    [`GET ${GITLAB}/connections`]: () => ({ body: CONNECTIONS }),
    [`GET ${GITLAB}/automations`]: () => ({
      body: {
        automations: [AUTOMATION],
        links: links.map((link) => ({
          id: link.id,
          repository: link.gitlabProject.path,
          enabled: link.enabled,
          webhook: link.webhook,
        })),
      },
    }),
    [`GET ${GITLAB}/events/dead`]: () => ({ body: { events: [] } }),
    ...routes,
  })
  renderWithProviders(
    <Routes>
      <Route
        path="/projets/:projectId"
        element={<ProjectPage />}
      >
        <Route
          path="gitlab"
          element={<ProjectGitlabTab />}
        />
      </Route>
    </Routes>,
    '/projets/p1/gitlab',
  )

  return fetchMock
}

const openDialog = async (user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> => {
  await user.click(await screen.findByRole('button', { name: 'Lier un dépôt' }))
  const dialog = await screen.findByRole('dialog', { name: 'Lier un dépôt GitLab' })
  await user.type(await within(dialog).findByLabelText('Projet GitLab'), 'equipe/outils')

  return dialog
}

beforeEach(() => {
  useAuthStore.setState({ user: null })
})
afterEach(restoreApi)

describe('lien d un dépôt : mode de réception des événements', () => {
  it('propose le webhook par défaut et envoie le choix fait', async () => {
    const user = userEvent.setup()
    const sent: unknown[] = []
    render({
      [`POST ${GITLAB}/links`]: (_url, body) => {
        sent.push(body)

        return { status: 201, body: MANUAL }
      },
    })

    const dialog = await openDialog(user)
    expect(
      within(dialog).getByRole('radio', { name: /Recevoir les événements par webhook/ }),
    ).toBeChecked()
    expect(within(dialog).getByText(/GitLab prévient Jalon en direct/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Rien n'est enregistré sur GitLab/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('radio', { name: /Sans webhook/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Lier le dépôt' }))

    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ project: 'equipe/outils', webhook: false })
  })

  const refusals: [string, Record<string, unknown>, RegExp, boolean][] = [
    ['hook_forbidden', {}, /rôle Maintainer ou Owner.*administrateur GitLab/, false],
    [
      'hook_url_rejected',
      { cause: 'local_address', origin: 'http://10.0.0.5:5180' },
      /refusé l'adresse http:\/\/10\.0\.0\.5:5180.*Allow requests to the local network/,
      true,
    ],
    [
      'hook_url_rejected',
      { cause: 'unresolved_host', origin: 'https://jalon.example.com' },
      /refusé l'adresse https:\/\/jalon\.example\.com : il n'arrive pas à en résoudre le nom/,
      true,
    ],
    [
      'hook_url_rejected',
      { cause: 'invalid_url', origin: 'ftp://jalon.example.com' },
      /ne la trouve pas valide.*APP_ORIGIN/,
      true,
    ],
    [
      'hook_url_rejected',
      { cause: 'other', origin: 'https://jalon.example.com' },
      /sans en donner la raison/,
      true,
    ],
    [
      'app_origin_unreachable',
      { origin: 'http://localhost:5180' },
      /configuré à l'adresse http:\/\/localhost:5180, une adresse locale/,
      true,
    ],
  ]
  for (const [reason, extra, message, offer] of refusals) {
    it(`explique le refus ${reason} ${String(extra['cause'] ?? '')} et ${offer ? 'propose' : 'ne propose pas'} de lier sans webhook`, async () => {
      const user = userEvent.setup()
      render({
        [`POST ${GITLAB}/links`]: () => ({
          status: 409,
          body: { statusCode: 409, reason, ...extra },
        }),
      })

      const dialog = await openDialog(user)
      await user.click(within(dialog).getByRole('button', { name: 'Lier le dépôt' }))

      expect(await within(dialog).findByText(message)).toBeInTheDocument()
      expect(within(dialog).queryByText(/Maintainer et/)).toBeNull()
      expect(within(dialog).queryAllByRole('button', { name: 'Lier sans webhook' })).toHaveLength(
        offer ? 1 : 0,
      )
    })
  }

  it('relie sans webhook en un clic après un refus de l adresse, puis ferme la boîte', async () => {
    const user = userEvent.setup()
    const sent: Record<string, unknown>[] = []
    render({
      [`POST ${GITLAB}/links`]: (_url, body) => {
        sent.push(body as Record<string, unknown>)

        return sent.length === 1
          ? {
              status: 409,
              body: {
                statusCode: 409,
                reason: 'app_origin_unreachable',
                origin: 'http://localhost:5180',
              },
            }
          : { status: 201, body: MANUAL }
      },
    })

    const dialog = await openDialog(user)
    await user.click(within(dialog).getByRole('button', { name: 'Lier le dépôt' }))
    await user.click(await within(dialog).findByRole('button', { name: 'Lier sans webhook' }))

    await waitFor(() => expect(sent).toHaveLength(2))
    expect(sent[0]).toMatchObject({ webhook: true })
    expect(sent[1]).toMatchObject({ webhook: false, project: 'equipe/outils' })
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Lier un dépôt GitLab' })).toBeNull(),
    )
  })
})

describe('dépôts liés sans webhook', () => {
  it('montre le mode manuel, son état, une action Resynchroniser en évidence et l activation du webhook', async () => {
    const user = userEvent.setup()
    render({}, [MANUAL])

    const row = (await screen.findByRole('row', { name: /equipe\/portail/ })) as HTMLElement
    expect(await within(row).findByText(/Aucun webhook : Jalon relit GitLab/)).toBeInTheDocument()
    expect(within(row).getAllByText('Synchronisation manuelle')).toHaveLength(1)
    expect(within(row).getByRole('button', { name: 'Resynchroniser' })).toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: /Actions du dépôt/ }))
    expect(await screen.findByRole('menuitem', { name: 'Activer le webhook' })).toBeInTheDocument()
  })

  it('un dépôt avec webhook ne montre ni le mode manuel ni l activation', async () => {
    const user = userEvent.setup()
    render({})

    const row = (await screen.findByRole('row', { name: /equipe\/portail/ })) as HTMLElement
    expect(await within(row).findByText('Fonctionne')).toBeInTheDocument()
    expect(within(row).queryByText('Synchronisation manuelle')).toBeNull()
    expect(within(row).queryByRole('button', { name: 'Resynchroniser' })).toBeNull()
    await user.click(within(row).getByRole('button', { name: /Actions du dépôt/ }))
    expect(screen.queryByRole('menuitem', { name: 'Activer le webhook' })).toBeNull()
  })

  it('resynchronise par le bouton et compte les branches et les commits relus', async () => {
    const user = userEvent.setup()
    render(
      {
        [`POST ${GITLAB}/links/l1/reconcile`]: () => ({
          body: { mergeRequests: 1, tags: 0, branches: 2, commits: 5, since: null },
        }),
      },
      [MANUAL],
    )

    await user.click(await screen.findByRole('button', { name: 'Resynchroniser' }))

    expect(
      await screen.findByText(
        'Resynchronisation de equipe/portail terminée : 1 merge request relue, 0 étiquette relue, 2 branches liées à un ticket et 5 commits relus.',
      ),
    ).toBeInTheDocument()
  })

  it('active le webhook et le dit', async () => {
    const user = userEvent.setup()
    const fetchMock = render(
      { [`POST ${GITLAB}/links/l1/register-webhook`]: () => ({ body: LINK }) },
      [MANUAL],
    )

    await user.click(await screen.findByRole('button', { name: /Actions du dépôt/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Activer le webhook' }))

    expect(
      await screen.findByText(/Le webhook de equipe\/portail est enregistré/),
    ).toBeInTheDocument()
    expect(callsTo(fetchMock, `POST ${GITLAB}/links/l1/register-webhook`)).toHaveLength(1)
  })

  it('explique le refus de l activation avec le même motif', async () => {
    const user = userEvent.setup()
    render(
      {
        [`POST ${GITLAB}/links/l1/register-webhook`]: () => ({
          status: 409,
          body: { statusCode: 409, reason: 'hook_forbidden' },
        }),
      },
      [MANUAL],
    )

    await user.click(await screen.findByRole('button', { name: /Actions du dépôt/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Activer le webhook' }))

    expect(await screen.findByText(/rôle Maintainer ou Owner/)).toBeInTheDocument()
  })

  it('le retrait dit qu il n y a rien à retirer sur GitLab', async () => {
    const user = userEvent.setup()
    render({ [`DELETE ${GITLAB}/links/l1`]: () => ({ body: { hookRemoved: true } }) }, [MANUAL])

    await user.click(await screen.findByRole('button', { name: /Actions du dépôt/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Délier le dépôt' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/lié sans webhook : rien n'est à retirer/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Délier' }))

    expect(await within(dialog).findByText(/Il n'avait pas de webhook/)).toBeInTheDocument()
  })

  it('les automatisations disent ce que la resynchronisation applique quand aucun dépôt n a de webhook', async () => {
    render({}, [MANUAL])

    expect(await screen.findByText(/Aucun dépôt de ce projet n'a de webhook/)).toBeInTheDocument()
  })

  it('pas de remarque quand un dépôt au moins a son webhook', async () => {
    render({}, [
      LINK,
      { ...MANUAL, id: 'l2', gitlabProject: { ...MANUAL.gitlabProject, path: 'equipe/docs' } },
    ])

    await screen.findByRole('table', { name: "Règles d'automatisation" })
    expect(screen.queryByText(/Aucun dépôt de ce projet n'a de webhook/)).toBeNull()
  })
})
