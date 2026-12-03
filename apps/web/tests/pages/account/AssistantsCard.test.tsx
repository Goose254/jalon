import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AssistantsCard } from '@/pages/account/security/AssistantsCard'
import { ASSISTANTS } from '@tests/utils/assistantsFixtures'
import { mockAuthApi } from '@tests/utils/authApi'
import type { FakeReply } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('carte des assistants connectés', () => {
  it("liste les assistants, ce qu'ils peuvent faire et où, avec l'adresse du serveur MCP", async () => {
    mockAuthApi({
      'GET /api/account/assistants': { body: { enabled: true, connections: ASSISTANTS } },
    })
    renderWithProviders(<AssistantsCard />)

    const table = await screen.findByRole('table', {
      name: 'Assistants autorisés sur votre compte',
    })
    expect(within(table).getByText('Claude Code')).toBeInTheDocument()
    expect(within(table).getByText('Application sans nom')).toBeInTheDocument()
    expect(within(table).getByText('Lecture seule')).toBeInTheDocument()
    expect(within(table).getByText('Lecture et écriture')).toBeInTheDocument()
    expect(within(table).getByText('Tous vos projets et espaces')).toBeInTheDocument()
    expect(within(table).getByText('ALPHA, élément supprimé')).toBeInTheDocument()
    expect(within(table).getByText('Jamais utilisé')).toBeInTheDocument()
    expect(screen.getByDisplayValue(`${window.location.origin}/api/mcp`)).toBeInTheDocument()
    expect(screen.getByText(/compte de service/)).toBeInTheDocument()
  })

  it("dit quand aucun assistant n'est connecté", async () => {
    mockAuthApi({ 'GET /api/account/assistants': { body: { enabled: true, connections: [] } } })
    renderWithProviders(<AssistantsCard />)

    expect(
      await screen.findByText("Aucun assistant n'est connecté à votre compte."),
    ).toBeInTheDocument()
  })

  it("dit que l'administrateur n'a pas activé les connexions, sans adresse à copier", async () => {
    mockAuthApi({ 'GET /api/account/assistants': { body: { enabled: false, connections: [] } } })
    renderWithProviders(<AssistantsCard />)

    expect(
      await screen.findByText(/n'a pas activé la connexion d'un assistant à votre compte/),
    ).toBeInTheDocument()
    expect(screen.queryByDisplayValue(`${window.location.origin}/api/mcp`)).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('désactivé, laisse révoquer un assistant resté connecté', async () => {
    mockAuthApi({
      'GET /api/account/assistants': { body: { enabled: false, connections: ASSISTANTS } },
    })
    renderWithProviders(<AssistantsCard />)

    expect(
      await screen.findByRole('button', { name: "Révoquer l'accès de Claude Code" }),
    ).toBeEnabled()
    expect(screen.getByText(/n'a pas activé/)).toBeInTheDocument()
  })

  it('révoque après confirmation, sans mot de passe, puis relit la liste', async () => {
    const user = userEvent.setup()
    let revoked = false
    const { fetchMock } = mockAuthApi({
      'GET /api/account/assistants': (): FakeReply => ({
        body: { enabled: true, connections: revoked ? ASSISTANTS.slice(1) : ASSISTANTS },
      }),
      [`DELETE /api/account/assistants/${ASSISTANTS[0]?.id ?? ''}`]: (): FakeReply => {
        revoked = true

        return { status: 204 }
      },
    })
    renderWithProviders(<AssistantsCard />)

    await user.click(await screen.findByRole('button', { name: "Révoquer l'accès de Claude Code" }))
    const dialog = await screen.findByRole('alertdialog', {
      name: "Révoquer l'accès de Claude Code ?",
    })
    await user.click(within(dialog).getByRole('button', { name: "Révoquer l'accès" }))

    await waitFor(() => expect(screen.queryByText('Claude Code')).not.toBeInTheDocument())
    const deletes: unknown[] = (fetchMock.mock.calls as [string, RequestInit | undefined][]).filter(
      ([url, init]: [string, RequestInit | undefined]): boolean =>
        init?.method === 'DELETE' && url.endsWith(ASSISTANTS[0]?.id ?? ''),
    )
    expect(deletes).toHaveLength(1)
  })

  it('dit quand la révocation échoue', async () => {
    const user = userEvent.setup()
    mockAuthApi({
      'GET /api/account/assistants': { body: { enabled: true, connections: ASSISTANTS } },
      [`DELETE /api/account/assistants/${ASSISTANTS[0]?.id ?? ''}`]: { status: 500, body: {} },
    })
    renderWithProviders(<AssistantsCard />)

    await user.click(await screen.findByRole('button', { name: "Révoquer l'accès de Claude Code" }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: "Révoquer l'accès" }))

    expect(await screen.findByText(/n'a pas pu être révoqué/)).toBeInTheDocument()
  })
})
