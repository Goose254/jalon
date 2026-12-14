import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { LanguageSwitch } from '@/components/ui/molecules/navigation/LanguageSwitch'
import i18n, { applyLanguage } from '@/i18n'
import { rememberLanguage } from '@/i18n/language'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(async () => {
  rememberLanguage('fr')
  await applyLanguage('fr')
  window.localStorage.clear()
})

describe('LanguageSwitch', () => {
  it('nomme chaque langue dans la sienne et marque celle affichée', () => {
    renderWithProviders(<LanguageSwitch />)

    expect(screen.getByRole('radiogroup', { name: 'Langue' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Français' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'English' })).not.toBeChecked()
  })

  it('passe la page dans la langue choisie et la garde sur le navigateur', async () => {
    renderWithProviders(<LanguageSwitch />)

    await userEvent.click(screen.getByRole('radio', { name: 'English' }))

    await waitFor(() => expect(i18n.language).toBe('en'))
    expect(document.documentElement.lang).toBe('en')
    expect(window.localStorage.getItem('jalon-language')).toBe('en')
    expect(screen.getByRole('radio', { name: 'English' })).toBeChecked()
  })
})
