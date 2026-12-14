import type { ReactElement } from 'react'
import type { InstanceInfo, Language } from '@jalon/shared'
import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useApplyLanguage } from '@/hooks/useApplyLanguage'
import i18n, { applyLanguage } from '@/i18n'
import { rememberLanguage } from '@/i18n/language'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const instance: { data: InstanceInfo | undefined } = { data: undefined }

vi.mock('@/hooks/useInstance', () => ({ useInstance: () => instance }))

const configured = (language: Language): InstanceInfo => ({
  configured: true,
  name: 'Jalon',
  timezone: 'Europe/Paris',
  dateFormat: 'long',
  language,
})

const Probe = ({ preference = null }: { preference?: Language | null }): ReactElement => {
  const ready: boolean = useApplyLanguage(preference)

  return <output>{ready ? 'prête' : 'en attente'}</output>
}

afterEach(async () => {
  instance.data = undefined
  rememberLanguage('fr')
  await applyLanguage('fr')
  window.localStorage.clear()
})

describe('useApplyLanguage', () => {
  // Premier essai du fichier : aucun choix n'est encore gardé sur ce navigateur.
  it("prend la langue de l'instance sans choix gardé, et n'est prête qu'une fois ses textes chargés", async () => {
    instance.data = configured('en')

    renderWithProviders(<Probe />)

    expect(screen.getByRole('status')).toHaveTextContent('en attente')
    expect(await screen.findByText('prête')).toBeInTheDocument()
    expect(i18n.language).toBe('en')
  })

  it('applique la préférence du compte et la garde sur le navigateur', async () => {
    instance.data = configured('fr')

    renderWithProviders(<Probe preference="en" />)

    await waitFor(() => expect(i18n.language).toBe('en'))
    expect(window.localStorage.getItem('jalon-language')).toBe('en')
    expect(await screen.findByText('prête')).toBeInTheDocument()
  })
})
