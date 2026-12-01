import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { McpHelp } from '@/pages/admin/serviceAccounts/McpHelp'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('McpHelp', () => {
  it("montre l'adresse du serveur MCP de l'instance et une configuration avec un jeton fictif", () => {
    renderWithProviders(<McpHelp />)

    const address: string = `${window.location.origin}/api/mcp`
    expect(screen.getByText('Connecter un assistant (MCP)')).toBeInTheDocument()
    expect(screen.getByDisplayValue(address)).toBeInTheDocument()
    expect(screen.getByDisplayValue(/^claude mcp add --transport http jalon /)).toBeInTheDocument()
    expect(screen.getByText(/"Authorization": "Bearer VOTRE_JETON"/)).toBeInTheDocument()
  })
})
