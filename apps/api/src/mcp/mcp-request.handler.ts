// -- Imports bibliothèques --
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { Injectable } from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { McpServerFactory } from './mcp-server.factory.js'
import type { Principal } from '../security/principal.js'

/** Une erreur JSON-RPC sans identifiant, dans la forme que la spécification prévoit pour un échec de transport. */
export const rpcError = (code: number, message: string): object => ({
  jsonrpc: '2.0',
  error: { code, message },
  id: null,
})

/**
 * Sert une requête MCP en mode sans état : un serveur et un transport neufs, une réponse JSON, rien gardé ensuite
 * (aucune session à reprendre, aucun flux ouvert). Un lot de messages est refusé, pour que chaque appel compte une
 * fois dans la limite de débit du jeton.
 */
@Injectable()
export class McpRequestHandler {
  constructor(private readonly factory: McpServerFactory) {}

  async handle(principal: Principal, request: Request, response: Response): Promise<void> {
    const body: unknown = request.body
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      response.status(400).json(rpcError(-32600, 'The body must be one JSON-RPC message.'))
      return
    }
    const server = this.factory.create(principal)
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    })
    response.on('close', () => {
      void transport.close()
      void server.close()
    })
    await server.connect(transport)
    await transport.handleRequest(request, response, body)
  }
}
