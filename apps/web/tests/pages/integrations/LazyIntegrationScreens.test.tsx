import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { LazyAdminServiceAccountsPage } from '@/pages/integrations/LazyIntegrationScreens'
import { mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(restoreApi)

describe('LazyAdminServiceAccountsPage', () => {
  it('charge la page des comptes de service à la première ouverture', async () => {
    mockApi({
      'GET /api/admin/service-accounts': () => ({ body: { serviceAccounts: [] } }),
    })
    renderWithProviders(<LazyAdminServiceAccountsPage />)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Comptes de service' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Aucun compte de service')).toBeInTheDocument()
  })
})
