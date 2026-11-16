// -- Imports bibliothèques --
import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import type { PrincipalRequest } from './principal.js'
import { resolveMarker } from './route-markers.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { UserService } from '../identity/user.service.js'
import { readSessionId } from '../session/session-cookie.js'
import { SessionService } from '../session/session.service.js'

/**
 * Deuxième garde global : sans session valable, toute requête est refusée en 401, sauf sur les routes
 * `@Public` et `@Internal`. Cookie absent ou mal formé, session inconnue ou expirée, compte absent ou
 * non actif, panne de Valkey ou de la base : le résultat est toujours un 401, jamais un passage.
 * Une session acceptée voit son échéance d'inactivité repoussée et le principal est posé sur la requête.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  private readonly logger = new Logger(SessionGuard.name)

  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly sessions: SessionService,
    private readonly users: UserService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      if (context.getType() !== 'http') {
        throw new UnauthorizedException()
      }
      const marker = resolveMarker(context.getHandler())
      if (marker?.kind === 'public' || marker?.kind === 'internal') {
        return true
      }
      if (await this.attachPrincipal(context.switchToHttp().getRequest<Request>())) {
        return true
      }
    } catch (error) {
      // Seul le message est journalisé : une erreur de Valkey ne doit pas emporter d'identifiant.
      this.logger.error(error instanceof Error ? error.message : 'erreur inattendue')
    }

    throw new UnauthorizedException()
  }

  private async attachPrincipal(request: Request): Promise<boolean> {
    const id = readSessionId(request, this.config)
    if (id === null) {
      return false
    }
    const session = await this.sessions.read(id)
    if (session === null) {
      return false
    }
    const user = await this.users.findById(session.userId)
    if (user === null || user.status !== 'active') {
      return false
    }
    await this.sessions.touch(session)
    const authenticated: PrincipalRequest = request
    authenticated.principal = {
      userId: user.id,
      sessionId: session.id,
      isInstanceAdmin: user.isInstanceAdmin,
    }

    return true
  }
}
