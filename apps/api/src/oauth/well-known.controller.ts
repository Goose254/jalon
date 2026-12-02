// -- Imports bibliothèques --
import { Get, Inject, Res } from '@nestjs/common'
import type { Response } from 'express'

// -- Imports internes --
import { endpointOf, issuerOf, mcpResourceOf } from './oauth-urls.js'
import { SCOPES_SUPPORTED } from './oauth.constants.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { OAuthController } from '../security/oauth-route.js'
import { Public } from '../security/route-markers.js'

/** Les documents changent avec la configuration seulement : un client peut les garder une heure. */
const CACHE = 'public, max-age=3600'

/**
 * Documents de découverte, à la racine du site comme les clients les cherchent : les métadonnées de la ressource
 * protégée (RFC 9728), à l'adresse dérivée du chemin du serveur MCP et, le même document, à la racine où un client MCP
 * le cherche ensuite, et celles du serveur d'autorisation (RFC 8414). Statiques : rien que ce que les spécifications
 * exigent, aucune donnée de l'instance.
 */
@OAuthController('.well-known')
export class WellKnownController {
  constructor(@Inject(APP_CONFIG) private readonly config: Env) {}

  @Public('EXP-14')
  @Get('oauth-protected-resource/api/mcp')
  protectedResource(@Res() response: Response): void {
    this.sendProtectedResource(response)
  }

  @Public('EXP-14')
  @Get('oauth-protected-resource')
  protectedResourceAtRoot(@Res() response: Response): void {
    this.sendProtectedResource(response)
  }

  private sendProtectedResource(response: Response): void {
    response.setHeader('Cache-Control', CACHE)
    response.json({
      resource: mcpResourceOf(this.config),
      authorization_servers: [issuerOf(this.config)],
      scopes_supported: SCOPES_SUPPORTED,
      bearer_methods_supported: ['header'],
    })
  }

  @Public('EXP-14')
  @Get('oauth-authorization-server')
  authorizationServer(@Res() response: Response): void {
    response.setHeader('Cache-Control', CACHE)
    response.json({
      issuer: issuerOf(this.config),
      authorization_endpoint: endpointOf(this.config, 'authorize'),
      token_endpoint: endpointOf(this.config, 'token'),
      registration_endpoint: endpointOf(this.config, 'register'),
      revocation_endpoint: endpointOf(this.config, 'revoke'),
      scopes_supported: SCOPES_SUPPORTED,
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: ['none'],
      revocation_endpoint_auth_methods_supported: ['none'],
      code_challenge_methods_supported: ['S256'],
      authorization_response_iss_parameter_supported: true,
    })
  }
}
