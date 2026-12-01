import type { AddressInfo } from 'node:net'

import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import request from 'supertest'

import type { AccountsContext } from './accounts.js'

export const MCP_PATH = '/api/mcp'

/** Fait écouter l'application sur un port éphémère et rend l'adresse de base. */
export const listen = async (context: AccountsContext): Promise<string> => {
  await context.app.listen(0, '127.0.0.1')
  const address = context.app.getHttpServer().address() as AddressInfo

  return `http://127.0.0.1:${address.port}`
}

/** Un client du SDK sur HTTP, jeton en en-tête `Authorization`. */
export const connect = async (baseUrl: string, token: string): Promise<Client> => {
  const client = new Client({ name: 'jalon-test', version: '1.0.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${baseUrl}${MCP_PATH}`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  )

  return client
}

/** Donnée structurée d'un résultat : lue par clé sans typage, pour des assertions lisibles. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Loose = Record<string, any>

export type ToolResult = CallToolResult & { structuredContent?: Loose }

/** Appelle un outil et rend son résultat. */
export const call = async (
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<ToolResult> => (await client.callTool({ name, arguments: args })) as ToolResult

/** Le texte du premier contenu d'un résultat. */
export const textOf = (result: CallToolResult): string => {
  const [first] = result.content
  return first?.type === 'text' ? first.text : ''
}

/** Un message JSON-RPC brut sur la route MCP, sans client : pour les refus que le SDK masquerait. */
export const rawPost = (
  context: AccountsContext,
  headers: Record<string, string>,
  body: unknown = { jsonrpc: '2.0', id: 1, method: 'tools/list' },
): request.Test => {
  const test = request(context.server())
    .post(MCP_PATH)
    .set('Accept', 'application/json, text/event-stream')
  for (const [name, value] of Object.entries(headers)) {
    test.set(name, value)
  }

  return test.send(body as object)
}
