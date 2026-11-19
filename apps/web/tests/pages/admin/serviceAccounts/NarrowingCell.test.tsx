import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { NarrowingCell } from '@/pages/admin/serviceAccounts/NarrowingCell'
import type { ApiToken } from '@/types/integrations/serviceAccounts.types'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const NAMES: ReadonlyMap<string, string> = new Map([
  ['p1', 'ALP - Portail'],
  ['s1', 'WIKI - Wiki'],
])

const token = (narrowing: ApiToken['narrowing']): ApiToken => ({
  id: 't',
  name: 'jeton',
  prefix: 'jln_',
  lastFour: '9fKq',
  expiresAt: '2027-01-01T00:00:00.000Z',
  narrowing,
  state: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  revokedAt: null,
  lastUsedAt: null,
  lastUsedIp: null,
})

describe('NarrowingCell', () => {
  it("dit qu'un jeton limité à un espace n'atteint aucun projet", () => {
    renderWithProviders(
      <NarrowingCell
        token={token({ spaces: ['s1'] })}
        names={NAMES}
      />,
    )

    expect(screen.getByText("Limité à : l'espace WIKI - Wiki; aucun projet")).toBeInTheDocument()
  })

  it("dit qu'un jeton limité à un projet n'atteint aucun espace", () => {
    renderWithProviders(
      <NarrowingCell
        token={token({ projects: ['p1'] })}
        names={NAMES}
      />,
    )

    expect(screen.getByText('Limité à : le projet ALP - Portail; aucun espace')).toBeInTheDocument()
  })

  it('ne limite rien sans cible', () => {
    renderWithProviders(
      <NarrowingCell
        token={token(null)}
        names={NAMES}
      />,
    )

    expect(screen.getByText('Toutes les permissions du compte')).toBeInTheDocument()
  })
})
