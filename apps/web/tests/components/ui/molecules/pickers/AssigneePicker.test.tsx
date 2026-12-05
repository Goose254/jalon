import { useState, type ReactElement } from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AssigneePicker } from '@/components/ui/molecules/pickers/AssigneePicker'
import { useAuthStore } from '@/store/useAuthStore'
import type { UserRef } from '@/types/issues/issues.types'
import { callsTo, mockApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const ADA: UserRef = { id: 'u1', displayName: 'Ada Admin', avatar: { kind: 'initials' } }
const SAM: UserRef = { id: 'u2', displayName: 'Sam Durand', avatar: { kind: 'initials' } }
const ZOE: UserRef = { id: 'u9', displayName: 'Zoé Zola', avatar: { kind: 'initials' } }
const PEOPLE_PATH = 'GET /api/projects/p1/people'

const Harness = ({
  initial = null,
  current = null,
  self = ADA,
  onChange,
}: {
  initial?: string | null
  current?: UserRef | null
  self?: UserRef | null
  onChange: (person: UserRef | null) => void
}): ReactElement => {
  const [value, setValue] = useState<string | null>(initial)

  return (
    <AssigneePicker
      projectId="p1"
      label="Responsable"
      value={value}
      current={current}
      self={self}
      unassignedLabel="Non assigné"
      onChange={(person: UserRef | null): void => {
        setValue(person?.id ?? null)
        onChange(person)
      }}
    />
  )
}

const serve = (): ReturnType<typeof vi.fn> =>
  mockApi({
    [PEOPLE_PATH]: (url: URL) => {
      const q: string = (url.searchParams.get('q') ?? '').toLowerCase()

      return {
        body: {
          people: [ADA, SAM].filter((person: UserRef): boolean =>
            person.displayName.toLowerCase().includes(q),
          ),
        },
      }
    },
  })

const openList = async (): Promise<void> => {
  await userEvent.click(screen.getByRole('button', { name: 'Changer : Responsable' }))
  await screen.findByRole('option', { name: /Sam Durand/ })
}

beforeEach(() => {
  useAuthStore.setState({
    user: { id: 'u1', email: 'ada@example.com', displayName: 'Ada Admin' } as never,
  })
})

afterEach(() => {
  useAuthStore.setState({ user: null })
  vi.unstubAllGlobals()
})

describe('AssigneePicker', () => {
  it('montre « Non assigné » sans responsable, puis la première page avec les avatars', async () => {
    const fetchMock = serve()
    renderWithProviders(<Harness onChange={vi.fn()} />)

    expect(screen.getByRole('group', { name: 'Responsable' })).toHaveTextContent('Non assigné')
    await openList()

    const sam = screen.getByRole('option', { name: /Sam Durand/ })
    expect(sam.querySelector('[data-avatar-size]')).not.toBeNull()
    expect(callsTo(fetchMock, PEOPLE_PATH)[0]?.searchParams.has('q')).toBe(false)
    expect(screen.getByRole('textbox', { name: 'Responsable' })).toHaveFocus()
  })

  it('épingle la personne connectée avec « (moi) », puis « Non assigné », sans doublon', async () => {
    serve()
    renderWithProviders(<Harness onChange={vi.fn()} />)
    await openList()

    const options = screen.getAllByRole('option')
    expect(options[0]).toHaveTextContent('Ada Admin (moi)')
    expect(options[0]?.querySelector('[data-avatar-size]')).not.toBeNull()
    expect(options[1]).toHaveTextContent('Non assigné')
    expect(options[1]?.querySelector('[data-avatar-size]')).toBeNull()
    expect(screen.getAllByRole('option', { name: /Ada Admin/ })).toHaveLength(1)
  })

  it("n'épingle personne quand la personne connectée n'est pas proposée", async () => {
    serve()
    renderWithProviders(
      <Harness
        self={null}
        onChange={vi.fn()}
      />,
    )
    await openList()

    expect(screen.getAllByRole('option')[0]).toHaveTextContent('Non assigné')
    expect(screen.queryByText('(moi)')).toBeNull()
  })

  it('cherche sur le serveur avec q après une pause et choisit au clavier', async () => {
    const onChange = vi.fn()
    const fetchMock = serve()
    renderWithProviders(<Harness onChange={onChange} />)
    await openList()

    await userEvent.type(screen.getByRole('textbox', { name: 'Responsable' }), 'sam')
    await waitFor(() =>
      expect(
        callsTo(fetchMock, PEOPLE_PATH).some(
          (url: URL): boolean => url.searchParams.get('q') === 'sam',
        ),
      ).toBe(true),
    )
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))
    await userEvent.keyboard('{ArrowDown}{Enter}')

    expect(onChange).toHaveBeenLastCalledWith(SAM)
    const chosen = screen.getByRole('group', { name: 'Responsable' })
    expect(chosen).toHaveTextContent('Sam Durand')
    expect(within(chosen).getByRole('button', { name: 'Changer : Responsable' })).toHaveFocus()
  })

  it('choisit « Non assigné »', async () => {
    const onChange = vi.fn()
    serve()
    renderWithProviders(
      <Harness
        initial="u2"
        onChange={onChange}
      />,
    )
    await openList()

    await userEvent.click(screen.getByRole('option', { name: 'Non assigné' }))

    expect(onChange).toHaveBeenLastCalledWith(null)
    expect(screen.getByRole('group', { name: 'Responsable' })).toHaveTextContent('Non assigné')
  })

  it('affiche le responsable hors de la page chargée par sa référence', async () => {
    serve()
    renderWithProviders(
      <Harness
        initial="u9"
        current={ZOE}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('group', { name: 'Responsable' })).toHaveTextContent('Zoé Zola')
  })

  it("dit qu'aucune personne n'est trouvée, et Échap rend le choix inchangé", async () => {
    const onChange = vi.fn()
    serve()
    renderWithProviders(
      <Harness
        initial="u2"
        onChange={onChange}
      />,
    )
    await openList()

    await userEvent.type(screen.getByRole('textbox', { name: 'Responsable' }), 'zz')
    expect(await screen.findByText('Aucune personne trouvée.')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('group', { name: 'Responsable' })).toHaveTextContent('Sam Durand')
    expect(screen.getByRole('button', { name: 'Changer : Responsable' })).toHaveFocus()
  })
})
