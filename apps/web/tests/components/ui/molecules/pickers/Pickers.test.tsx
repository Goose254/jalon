import { useState, type ReactElement } from 'react'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { GroupPicker } from '@/components/ui/molecules/pickers/GroupPicker'
import { UserPicker } from '@/components/ui/molecules/pickers/UserPicker'
import type { DirectoryGroup, DirectoryUser } from '@/types/directory/directory.types'
import { callsTo, mockApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const CAMILLE: DirectoryUser = {
  id: 'u1',
  displayName: 'Camille Laurent',
  email: 'camille.laurent@example.com',
}

const UserHarness = ({
  onChange,
}: {
  onChange: (user: DirectoryUser | null) => void
}): ReactElement => {
  const [value, setValue] = useState<DirectoryUser | null>(null)

  return (
    <UserPicker
      value={value}
      onChange={(user: DirectoryUser | null): void => {
        setValue(user)
        onChange(user)
      }}
    />
  )
}

const GroupHarness = (): ReactElement => {
  const [value, setValue] = useState<DirectoryGroup | null>(null)

  return (
    <GroupPicker
      value={value}
      onChange={setValue}
    />
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('UserPicker', () => {
  it("n'interroge l'annuaire qu'à partir de deux lettres, après une pause", async () => {
    const fetchMock = mockApi({
      'GET /api/directory/users': () => ({ body: { users: [CAMILLE] } }),
    })
    renderWithProviders(<UserHarness onChange={vi.fn()} />)

    await userEvent.type(screen.getByRole('textbox', { name: 'Personne' }), 'c')
    await new Promise((resolve) => setTimeout(resolve, 450))
    expect(callsTo(fetchMock, 'GET /api/directory/users')).toHaveLength(0)

    await userEvent.type(screen.getByRole('textbox', { name: 'Personne' }), 'am')
    await screen.findByRole('option', { name: /Camille Laurent/ })

    const calls = callsTo(fetchMock, 'GET /api/directory/users')
    expect(calls).toHaveLength(1)
    expect(calls[0]?.searchParams.get('q')).toBe('cam')
  })

  it('choisit une personne au clavier puis la retire', async () => {
    const onChange = vi.fn()
    mockApi({ 'GET /api/directory/users': () => ({ body: { users: [CAMILLE] } }) })
    renderWithProviders(<UserHarness onChange={onChange} />)

    await userEvent.type(screen.getByRole('textbox', { name: 'Personne' }), 'cam')
    await screen.findByRole('option', { name: /Camille Laurent/ })
    await userEvent.keyboard('{ArrowDown}{Enter}')

    expect(onChange).toHaveBeenLastCalledWith(CAMILLE)
    expect(screen.getByText('camille.laurent@example.com')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Retirer la personne choisie' }))
    expect(onChange).toHaveBeenLastCalledWith(null)
    expect(await screen.findByRole('textbox', { name: 'Personne' })).toHaveFocus()
  })

  it("dit qu'aucune personne n'est trouvée", async () => {
    mockApi({ 'GET /api/directory/users': () => ({ body: { users: [] } }) })
    renderWithProviders(<UserHarness onChange={vi.fn()} />)

    await userEvent.type(screen.getByRole('textbox', { name: 'Personne' }), 'zz')

    expect(await screen.findByText('Aucune personne trouvée.')).toBeInTheDocument()
  })

  it("annonce l'échec de la recherche", async () => {
    mockApi({ 'GET /api/directory/users': () => ({ status: 403 }) })
    renderWithProviders(<UserHarness onChange={vi.fn()} />)

    await userEvent.type(screen.getByRole('textbox', { name: 'Personne' }), 'zz')

    await waitFor(() =>
      expect(screen.getByText('La recherche a échoué. Veuillez réessayer.')).toBeInTheDocument(),
    )
  })
})

describe('GroupPicker', () => {
  it('propose les groupes avec leur effectif', async () => {
    mockApi({
      'GET /api/directory/groups': () => ({
        body: { groups: [{ id: 'g1', name: 'Équipe support', memberCount: 6 }] },
      }),
    })
    renderWithProviders(<GroupHarness />)

    await userEvent.type(screen.getByRole('textbox', { name: 'Groupe' }), 'sup')
    await userEvent.click(await screen.findByRole('option', { name: /Équipe support/ }))

    expect(screen.getByText('6 membres')).toBeInTheDocument()
  })
})
