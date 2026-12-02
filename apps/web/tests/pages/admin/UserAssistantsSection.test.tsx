import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { UserAssistantsSection } from '@/pages/admin/users/UserAssistantsSection'
import { ASSISTANTS } from '@tests/utils/assistantsFixtures'
import { callsTo, mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const USER_ID: string = '00000000-0000-7000-8000-000000000011'
const PATH: string = `/api/admin/users/${USER_ID}/assistants`

afterEach(() => {
  restoreApi()
})

describe("assistants connectés d'un compte, vus par l'administration", () => {
  it('liste les assistants du compte et en révoque un après confirmation', async () => {
    const user = userEvent.setup()
    let revoked = false
    const fetchMock = mockApi({
      [`GET ${PATH}`]: () => ({
        body: { connections: revoked ? ASSISTANTS.slice(1) : ASSISTANTS },
      }),
      [`DELETE ${PATH}/${ASSISTANTS[0]?.id ?? ''}`]: () => {
        revoked = true

        return { status: 204 }
      },
    })
    renderWithProviders(
      <UserAssistantsSection
        userId={USER_ID}
        locked={false}
      />,
    )

    const table = await screen.findByRole('table', { name: 'Assistants autorisés sur ce compte' })
    expect(within(table).getByText('Claude Code')).toBeInTheDocument()
    expect(within(table).getByText('Tous ses projets et espaces')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Assistants connectés (2)' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: "Révoquer l'accès de Claude Code" }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: "Révoquer l'accès" }))

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Assistants connectés (1)' })).toBeInTheDocument(),
    )
    expect(callsTo(fetchMock, `DELETE ${PATH}/${ASSISTANTS[0]?.id ?? ''}`)).toHaveLength(1)
  })

  it("cache la révocation sur le compte d'un administrateur que la personne ne peut pas modifier", async () => {
    mockApi({ [`GET ${PATH}`]: () => ({ body: { connections: ASSISTANTS } }) })
    renderWithProviders(
      <UserAssistantsSection
        userId={USER_ID}
        locked
      />,
    )

    expect(await screen.findByText('Claude Code')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Révoquer/ })).not.toBeInTheDocument()
  })

  it("dit quand le compte n'a aucun assistant", async () => {
    mockApi({ [`GET ${PATH}`]: () => ({ body: { connections: [] } }) })
    renderWithProviders(
      <UserAssistantsSection
        userId={USER_ID}
        locked={false}
      />,
    )

    expect(await screen.findByText('Aucun assistant connecté.')).toBeInTheDocument()
  })
})
