// -- Imports bibliothèques --
import { Delete, Get, Post, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { McpRequestHandler, rpcError } from './mcp-request.handler.js'
import { McpController } from '../security/mcp-route.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/**
 * `/api/mcp` : l'unique point d'entrée du serveur MCP, authentifié par un jeton de compte de service et rien d'autre.
 * Seul `POST` porte des messages ; `GET` et `DELETE` répondent 405, car il n'y a ni flux serveur ni session à fermer.
 */
@McpController()
export class McpHttpController {
  constructor(private readonly handler: McpRequestHandler) {}

  @Authenticated()
  @Post()
  async messages(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    await this.handler.handle(principal, request, response)
  }

  @Authenticated()
  @Get()
  stream(@Res() response: Response): void {
    refuse(response)
  }

  @Authenticated()
  @Delete()
  close(@Res() response: Response): void {
    refuse(response)
  }
}

const refuse = (response: Response): void => {
  response.setHeader('Allow', 'POST')
  response.status(405).json(rpcError(-32000, 'Method not allowed: this server is stateless.'))
}
