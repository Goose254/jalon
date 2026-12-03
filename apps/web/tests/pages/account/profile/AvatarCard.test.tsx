import { Route, Routes } from 'react-router'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ProfilePage } from '@/pages/account/profile/ProfilePage'
import { useAuthStore } from '@/store/useAuthStore'
import { PROFILE } from '@tests/utils/accountApi'
import { mockAuthApi, type FakeReply } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

vi.mock('@/pages/account/profile/avatarFile.utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/pages/account/profile/avatarFile.utils')>()),
  loadPickedImage: vi.fn((): Promise<unknown> =>
    Promise.resolve({
      url: 'data:image/png;base64,AAAA',
      image: new Image(),
      width: 400,
      height: 400,
    }),
  ),
  renderCrop: vi.fn((): Promise<Blob> => Promise.resolve(new Blob(['png'], { type: 'image/png' }))),
}))

const renderPage = (): void => {
  renderWithProviders(
    <Routes>
      <Route
        path="/compte/profil"
        element={<ProfilePage />}
      />
    </Routes>,
    '/compte/profil',
  )
}

const withAvatar = (avatar: Record<string, unknown>): FakeReply => ({
  body: { ...(PROFILE as { body: object }).body, avatar },
})

afterEach(() => {
  vi.unstubAllGlobals()
  useAuthStore.getState().clear()
})

describe("carte Avatar : trois sortes d'avatar", () => {
  it("propose les initiales, les images de l'application et la photo, et ouvre sur la sorte en place", async () => {
    mockAuthApi({ 'GET /api/account/profile': withAvatar({ kind: 'preset', preset: 'peak' }) })
    renderPage()

    const kinds = await screen.findByRole('radiogroup', { name: "Sorte d'avatar" })
    expect(within(kinds).getByRole('radio', { name: 'Images' })).toBeChecked()
    const group = screen.getByRole('group', { name: "Image de l'application" })
    expect(within(group).getAllByRole('radio')).toHaveLength(16)
    expect(within(group).getByRole('radio', { name: 'Sommet' })).toBeChecked()
  })

  it("enregistre l'image choisie dans la liste fermée dès le choix", async () => {
    const { sent } = mockAuthApi({
      'GET /api/account/profile': PROFILE,
      'PUT /api/account/avatar': { status: 204 },
    })
    renderPage()

    await userEvent.click(await screen.findByRole('radio', { name: 'Images' }))
    await userEvent.click(await screen.findByRole('radio', { name: 'Orbite' }))

    await waitFor(() => expect(sent['PUT /api/account/avatar']).toEqual([{ preset: 'orbit' }]))
    expect(await screen.findByText('Image enregistrée.')).toBeVisible()
  })

  it("choisir une couleur quand l'avatar est une photo revient d'abord aux initiales", async () => {
    const { fetchMock } = mockAuthApi({
      'GET /api/account/profile': withAvatar({ kind: 'image', version: 2 }),
      'DELETE /api/account/avatar': { status: 204 },
      'PATCH /api/account/profile': withAvatar({ kind: 'initials', color: 'ok' }),
    })
    renderPage()

    await userEvent.click(await screen.findByRole('radio', { name: 'Initiales' }))
    await userEvent.click(await screen.findByRole('radio', { name: 'Vert' }))

    await waitFor(() => expect(screen.getByText('Couleur enregistrée.')).toBeVisible())
    const calls = fetchMock.mock.calls
      .map(
        (call: unknown[]): string =>
          `${(call[1] as { method?: string })?.method ?? 'GET'} ${String(call[0])}`,
      )
      .filter((call: string): boolean => /avatar|profile/.test(call) && !call.startsWith('GET'))
    expect(calls).toEqual(['DELETE /api/account/avatar', 'PATCH /api/account/profile'])
  })

  it("refuse un fichier d'un autre type ou trop lourd avant tout envoi", async () => {
    const { sent } = mockAuthApi({ 'GET /api/account/profile': PROFILE })
    renderPage()

    await userEvent.click(await screen.findByRole('radio', { name: 'Ma photo' }))
    const input = screen.getByLabelText('Choisir une photo', { selector: 'input' })
    await userEvent.upload(input, new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }), {
      applyAccept: false,
    })

    expect(
      await screen.findByText("Ce fichier n'est pas une image PNG, JPEG ou WebP."),
    ).toBeVisible()
    await userEvent.upload(
      input,
      new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'grande.png', { type: 'image/png' }),
    )
    expect(await screen.findByText('Ce fichier dépasse 2 Mo.')).toBeVisible()
    expect(sent['PUT /api/account/avatar/image']).toBeUndefined()
  })

  it("cadre la photo dans une boîte chargée à la demande, puis envoie l'image redessinée", async () => {
    const { fetchMock } = mockAuthApi({
      'GET /api/account/profile': PROFILE,
      'PUT /api/account/avatar/image': { status: 204 },
    })
    renderPage()

    await userEvent.click(await screen.findByRole('radio', { name: 'Ma photo' }))
    await userEvent.upload(
      screen.getByLabelText('Choisir une photo', { selector: 'input' }),
      new File(['x'], 'moi.png', { type: 'image/png' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Cadrer ma photo' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Utiliser cette photo' }))

    await waitFor(() => expect(screen.getByText('Photo enregistrée.')).toBeVisible())
    const put = fetchMock.mock.calls.find(
      (call: unknown[]): boolean => call[0] === '/api/account/avatar/image',
    )
    expect((put?.[1] as { body: unknown }).body).toBeInstanceOf(Blob)
  })

  it("montre le texte du motif quand le serveur refuse l'image", async () => {
    mockAuthApi({
      'GET /api/account/profile': PROFILE,
      'PUT /api/account/avatar/image': {
        status: 400,
        body: { statusCode: 400, reason: 'animated' },
      },
    })
    renderPage()

    await userEvent.click(await screen.findByRole('radio', { name: 'Ma photo' }))
    await userEvent.upload(
      screen.getByLabelText('Choisir une photo', { selector: 'input' }),
      new File(['x'], 'moi.png', { type: 'image/png' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Cadrer ma photo' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Utiliser cette photo' }))

    expect(
      await within(dialog).findByText('Les images animées ne sont pas acceptées.'),
    ).toBeVisible()
  })

  it('retire la photo : retour aux initiales', async () => {
    const { fetchMock } = mockAuthApi({
      'GET /api/account/profile': withAvatar({ kind: 'image', version: 1 }),
      'DELETE /api/account/avatar': { status: 204 },
    })
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Retirer ma photo' }))

    expect(await screen.findByText('Photo retirée : vos initiales sont de retour.')).toBeVisible()
    expect(
      fetchMock.mock.calls.some((call: unknown[]): boolean => call[0] === '/api/account/avatar'),
    ).toBe(true)
  })
})
