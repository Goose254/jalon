import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { LazyAdminIntegrationsPage } from '@/pages/gitlab/LazyGitlabScreens'
import { mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(restoreApi)

describe('LazyAdminIntegrationsPage', () => {
  it('charge la page des intégrations à la première ouverture', async () => {
    mockApi({
      'GET /api/admin/integrations/gitlab/connections': () => ({ body: { connections: [] } }),
    })
    renderWithProviders(<LazyAdminIntegrationsPage />)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Intégrations' }),
    ).toBeInTheDocument()
  })
})
