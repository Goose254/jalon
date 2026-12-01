import { describe, expect, it } from 'vitest'

import {
  claudeCodeCommand,
  MCP_PATH,
  mcpServersConfig,
} from '@/pages/admin/serviceAccounts/mcpHelp.utils'

const ADDRESS: string = `https://jalon.example.com${MCP_PATH}`

describe('mcpHelp.utils', () => {
  it('écrit la commande de Claude Code avec le jeton fictif', () => {
    expect(claudeCodeCommand(ADDRESS, 'VOTRE_JETON')).toBe(
      'claude mcp add --transport http jalon https://jalon.example.com/api/mcp --header "Authorization: Bearer VOTRE_JETON"',
    )
  })

  it('écrit un fichier mcpServers valide avec l adresse et l en-tête', () => {
    const parsed: unknown = JSON.parse(mcpServersConfig(ADDRESS, 'VOTRE_JETON'))

    expect(parsed).toEqual({
      mcpServers: {
        jalon: {
          type: 'http',
          url: ADDRESS,
          headers: { Authorization: 'Bearer VOTRE_JETON' },
        },
      },
    })
  })
})
