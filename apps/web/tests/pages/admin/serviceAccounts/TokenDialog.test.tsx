import { useState, type ReactElement } from 'react'
import type { PermissionKey } from '@jalon/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { TokenDialog } from '@/pages/admin/serviceAccounts/TokenDialog'
import { mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const SECRET = 'jln_SECRET_UNIT_TEST_VALUE_9fKq'
const ACCOUNT = {
  id: 'a1',
  name: 'Robot de livraison',
  description: '',
  active: true,
  createdAt: '2026-11-01T00:00:00.000Z',
  createdBy: null,
  activeTokenCount: 0,
  grantCount: 1,
  nextTokenExpiry: null,
  lastUsedAt: null,
  effectiveKeys: ['project.read', 'issue.create'] as PermissionKey[],
}
const CREATED = {
  id: 't1',
  name: 'ci',
  prefix: 'jln_',
  lastFour: '9fKq',
  expiresAt: '2027-01-01T00:00:00.000Z',
  narrowing: null,
  state: 'active',
  createdAt: '2026-11-18T00:00:00.000Z',
  revokedAt: null,
  lastUsedAt: null,
  lastUsedIp: null,
  token: SECRET,
}

afterEach(restoreApi)

const Harness = ({ onClose }: { onClose: () => void }): ReactElement => {
  const [opened, setOpened] = useState<boolean>(true)

  return (
    <TokenDialog
      account={ACCOUNT}
      grants={[]}
      opened={opened}
      onClose={(): void => {
        onClose()
        setOpened(false)
      }}
    />
  )
}

describe('TokenDialog', () => {
  it("montre la valeur une seule fois, ne se ferme qu'après confirmation, puis l'efface", async () => {
    mockApi({
      'POST /api/admin/service-accounts/a1/tokens': () => ({ status: 201, body: CREATED }),
    })
    const onClose = vi.fn()
    renderWithProviders(<Harness onClose={onClose} />)

    const form = await screen.findByRole('dialog', { name: /Nouveau jeton de Robot de livraison/ })
    await userEvent.type(within(form).getByLabelText('Nom du jeton'), 'ci')
    await userEvent.click(within(form).getByRole('button', { name: 'Créer le jeton' }))

    const result = await screen.findByRole('dialog', { name: 'Jeton créé' })
    expect(within(result).getByRole('textbox', { name: 'Valeur du jeton' })).toHaveValue(SECRET)
    const close = within(result).getByRole('button', { name: 'Fermer' })
    expect(close).toBeDisabled()
    await userEvent.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()

    await userEvent.click(within(result).getByLabelText("J'ai copié le jeton"))
    await userEvent.click(close)

    expect(onClose).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(document.body.innerHTML).not.toContain(SECRET)
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(SECRET)
  })

  it('refuse une échéance libre hors des bornes avant tout envoi', async () => {
    const fetchMock = mockApi({})
    renderWithProviders(
      <TokenDialog
        account={ACCOUNT}
        grants={[]}
        opened
        onClose={vi.fn()}
      />,
    )
    const form = await screen.findByRole('dialog', { name: /Nouveau jeton/ })
    await userEvent.type(within(form).getByLabelText('Nom du jeton'), 'libre')
    await userEvent.click(within(form).getByText('Autre date'))
    await userEvent.click(within(form).getByRole('button', { name: 'Créer le jeton' }))

    expect(
      await within(form).findByText(/Choisir une date entre demain et un an/),
    ).toBeInTheDocument()
    expect(
      fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'POST'),
    ).toBe(false)
  })

  it('ne propose que les permissions que le compte détient effectivement', async () => {
    mockApi({})
    renderWithProviders(
      <TokenDialog
        account={ACCOUNT}
        grants={[]}
        opened
        onClose={vi.fn()}
      />,
    )
    const form = await screen.findByRole('dialog', { name: /Nouveau jeton/ })
    await userEvent.click(within(form).getByText('Limiter les permissions'))

    expect(within(form).getByLabelText(/Consulter le projet/)).toBeInTheDocument()
    expect(within(form).getByLabelText(/Créer des tickets/)).toBeInTheDocument()
    // Les deux cases de limitation et une case par clé tenue : rien d'autre n'est proposé.
    expect(within(form).getAllByRole('checkbox')).toHaveLength(4)
  })

  it("n'offre que les projets que l'appelant détient et impose la limite quand le compte en porte d'autres", async () => {
    const fetchMock = mockApi({
      'POST /api/admin/service-accounts/a1/tokens': () => ({ status: 201, body: CREATED }),
    })
    const grant = (id: string, key: string, delegable: boolean) => ({
      id,
      role: { id: 'r', slug: 'project-lead', name: 'Responsable', isSystem: true },
      scopeType: 'project' as const,
      project: { id: `p-${key}`, key, name: key },
      space: null,
      grantedAt: '2026-11-01T00:00:00.000Z',
      delegable,
    })
    renderWithProviders(
      <TokenDialog
        account={ACCOUNT}
        grants={[grant('g1', 'ALP', true), grant('g2', 'SEC', false)]}
        opened
        onClose={(): void => undefined}
      />,
    )

    const form = await screen.findByRole('dialog', { name: /Nouveau jeton de Robot de livraison/ })
    expect(
      within(form).getByText(/Vous ne détenez pas tous les droits que porte ce compte/),
    ).toBeInTheDocument()
    expect(within(form).getByRole('checkbox', { name: /ALP/ })).toBeInTheDocument()
    expect(within(form).queryByRole('checkbox', { name: /SEC/ })).toBeNull()

    await userEvent.type(within(form).getByLabelText('Nom du jeton'), 'ci')
    await userEvent.click(within(form).getByRole('button', { name: 'Créer le jeton' }))
    expect(within(form).getByText(/Cochez au moins un projet ou un espace/)).toBeInTheDocument()

    await userEvent.click(within(form).getByRole('checkbox', { name: /ALP/ }))
    await userEvent.click(within(form).getByRole('button', { name: 'Créer le jeton' }))

    await waitFor(() => {
      const sent = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
      expect(JSON.parse(String(sent?.[1]?.body))).toMatchObject({ projects: ['p-ALP'] })
    })
  })
})
