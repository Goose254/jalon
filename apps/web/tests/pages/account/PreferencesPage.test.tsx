import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PreferencesPage } from '@/pages/account/preferences/PreferencesPage'
import { useAuthStore } from '@/store/useAuthStore'
import { mockAuthApi, FAKE_ME } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const ME = (preferences: object) => ({ body: { ...FAKE_ME, avatarColor: null, preferences } })

const DEFAULTS = { timeZone: null, dateFormat: null, theme: null, startPage: 'home' }

afterEach(() => {
  vi.unstubAllGlobals()
  useAuthStore.getState().clear()
})

describe('page Préférences', () => {
  it("part des valeurs de l'instance, montre la langue en ligne fixe et enregistre chaque choix", async () => {
    const { sent } = mockAuthApi({
      'GET /api/auth/me': ME(DEFAULTS),
      'PATCH /api/account/preferences': { body: { ...DEFAULTS, timeZone: 'America/Toronto' } },
    })
    renderWithProviders(<PreferencesPage />)

    const zone = await screen.findByLabelText('Fuseau horaire')
    expect(zone).toHaveValue('')
    expect(
      await screen.findByRole('option', { name: "Celui de l'instance (Europe/Paris)" }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Format de date')).toHaveValue('')
    expect(screen.getByLabelText('Page de départ')).toHaveValue('home')
    expect(screen.getByText('Français')).toBeVisible()
    expect(screen.queryByRole('combobox', { name: /Langue/ })).not.toBeInTheDocument()

    await userEvent.selectOptions(zone, 'America/Toronto')

    expect(await screen.findByText('Préférences enregistrées.')).toBeVisible()
    expect(sent['PATCH /api/account/preferences']).toEqual([{ timeZone: 'America/Toronto' }])
  })

  it("remet le fuseau à celui de l'instance par null, et enregistre le format et la page de départ", async () => {
    const { sent } = mockAuthApi({
      'GET /api/auth/me': ME({ ...DEFAULTS, timeZone: 'Asia/Tokyo', dateFormat: 'long' }),
      'PATCH /api/account/preferences': { body: DEFAULTS },
    })
    renderWithProviders(<PreferencesPage />)

    await userEvent.selectOptions(await screen.findByLabelText('Fuseau horaire'), '')
    await userEvent.selectOptions(screen.getByLabelText('Format de date'), 'short')
    await userEvent.selectOptions(screen.getByLabelText('Page de départ'), 'my_tickets')

    await screen.findByText('Préférences enregistrées.')
    expect(sent['PATCH /api/account/preferences']).toEqual([
      { timeZone: null },
      { dateFormat: 'short' },
      { startPage: 'my_tickets' },
    ])
  })

  it("propose l'onglet d'ouverture d'un projet sous les noms de la barre, celui du projet par défaut", async () => {
    const { sent } = mockAuthApi({
      'GET /api/auth/me': ME(DEFAULTS),
      'PATCH /api/account/preferences': { body: { ...DEFAULTS, projectEntryTab: 'backlog' } },
    })
    renderWithProviders(<PreferencesPage />)

    const field = await screen.findByLabelText("Onglet d'ouverture d'un projet")
    expect(field).toHaveValue('project')
    expect(
      within(field)
        .getAllByRole('option')
        .map((option: HTMLElement) => option.textContent),
    ).toEqual([
      'Celui choisi par le projet',
      'Tickets',
      'Tableau',
      'Backlog',
      'Planification',
      'Documents',
      'Rapports',
      'Aperçu',
    ])

    await userEvent.selectOptions(field, 'backlog')

    await screen.findByText('Préférences enregistrées.')
    expect(sent['PATCH /api/account/preferences']).toEqual([{ projectEntryTab: 'backlog' }])
  })

  it('enregistre le thème sur le compte', async () => {
    const { sent } = mockAuthApi({
      'GET /api/auth/me': ME(DEFAULTS),
      'PATCH /api/account/preferences': { body: { ...DEFAULTS, theme: 'dark' } },
    })
    renderWithProviders(<PreferencesPage />)

    await userEvent.selectOptions(await screen.findByLabelText('Thème'), 'dark')

    await screen.findByText('Préférences enregistrées.')
    expect(sent['PATCH /api/account/preferences']).toEqual([{ theme: 'dark' }])
  })

  it('un échec est annoncé', async () => {
    mockAuthApi({
      'GET /api/auth/me': ME(DEFAULTS),
      'PATCH /api/account/preferences': { status: 500, body: {} },
    })
    renderWithProviders(<PreferencesPage />)

    await userEvent.selectOptions(await screen.findByLabelText('Page de départ'), 'my_tickets')

    expect(await screen.findByRole('alert')).toHaveTextContent("n'ont pas pu être enregistrées")
  })
})
