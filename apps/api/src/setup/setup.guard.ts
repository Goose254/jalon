// -- Imports bibliothèques --
import { SETUP_TOKEN_HEADER } from '@jalon/shared'
import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { SetupTokenService } from './setup-token.service.js'
import { AuthThrottleService } from '../auth/auth-throttle.service.js'
import { originOf } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { SetupStateService } from '../settings/setup-state.service.js'

/**
 * Garde des routes de l'installation, après les gardes globaux (CSRF compris : la page envoie l'en-tête et l'origine
 * habituels). Installation finie : 404 sans rien lire d'autre. Sinon limite par adresse, comptée avant le jeton, puis le
 * jeton de l'en-tête ; un jeton absent, faux ou expiré répond le même 404 qu'une installation finie.
 */
@Injectable()
export class SetupGuard implements CanActivate {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly state: SetupStateService,
    private readonly tokens: SetupTokenService,
    private readonly throttle: AuthThrottleService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>()
    if (!(await this.state.isOpen())) {
      throw new NotFoundException()
    }
    await this.throttle.setupRoute(originOf(request, this.config).ip)
    const presented = request.headers[SETUP_TOKEN_HEADER]
    if (typeof presented !== 'string' || !(await this.tokens.verify(presented))) {
      throw new NotFoundException()
    }

    return true
  }
}
