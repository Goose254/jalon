// -- Imports bibliothèques --
import { Inject, Injectable } from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { looksPersonal } from './oauth-token.format.js'
import { PersonalTokenAuthenticator } from './personal-token.authenticator.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { tooManyRequests } from '../rate-limit/bearer-admission.js'
import {
  API_AUTH_FAILURES_PER_ADDRESS,
  RATE_WINDOW_MS,
} from '../rate-limit/rate-limit.constants.js'
import { RateLimitService } from '../rate-limit/rate-limit.service.js'
import { clientAddress } from '../security/client-address.js'
import {
  ApiTokenAuthenticator,
  BEARER_FAILURES,
} from '../service-accounts/tokens/api-token-authenticator.service.js'
import { bearerOf } from '../service-accounts/tokens/api-token.format.js'

/**
 * Authentification de `/api/mcp` : le préfixe du jeton choisit l'authentificateur. Un jeton de connexion (`jlp_`) passe
 * par celui des connexions d'assistants ; tout le reste, par celui des jetons de compte de service, inchangé. Les deux
 * partagent la limite des échecs par adresse.
 */
@Injectable()
export class McpBearerAuthenticator {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Pick<Env, 'TRUSTED_PROXY_HOPS'>,
    private readonly apiTokens: ApiTokenAuthenticator,
    private readonly personal: PersonalTokenAuthenticator,
    private readonly limits: RateLimitService,
  ) {}

  async authenticate(request: Request, response: Response): Promise<void> {
    const token = bearerOf(request.headers.authorization)
    if (token === null || !looksPersonal(token)) {
      return this.apiTokens.authenticate(request, response)
    }
    const address = clientAddress(request, this.config.TRUSTED_PROXY_HOPS) ?? 'unknown'
    if (await this.limits.reached(BEARER_FAILURES, address, API_AUTH_FAILURES_PER_ADDRESS)) {
      throw tooManyRequests(RATE_WINDOW_MS, response)
    }

    return this.personal.authenticate(token, request, response, address)
  }
}
