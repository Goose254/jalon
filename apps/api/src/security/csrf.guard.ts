// -- Imports bibliothèques --
import { ForbiddenException, HttpException, Inject, Injectable, Logger } from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { resolveMarker } from './route-markers.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

const SAFE_METHODS: readonly string[] = ['GET', 'HEAD']

/** Préfixe des récepteurs de webhooks : des requêtes d'un autre site, protégées par le secret de chaque lien. */
const HOOK_PREFIX = '/hooks/'

/**
 * Garde global placé avant tous les autres, routes publiques comprises : une requête qui modifie
 * l'état porte l'en-tête `X-Jalon-CSRF: 1` et une `Origin` égale à l'origine du site. Une origine
 * absente est refusée. Tout état inattendu refuse. Seule exception, la plus étroite possible : une route `@Public` sous
 * `/hooks/`, que des serveurs appellent sans en-tête ni origine du site.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly logger = new Logger(CsrfGuard.name)

  constructor(@Inject(APP_CONFIG) private readonly config: Env) {}

  canActivate(context: ExecutionContext): boolean {
    try {
      if (context.getType() !== 'http') {
        throw new ForbiddenException()
      }
      const request = context.switchToHttp().getRequest<Request>()
      if (SAFE_METHODS.includes(request.method.toUpperCase())) {
        return true
      }
      if (
        request.path.startsWith(HOOK_PREFIX) &&
        resolveMarker(context.getHandler())?.kind === 'public'
      ) {
        return true
      }
      if (
        request.headers['x-jalon-csrf'] === '1' &&
        request.headers.origin === this.config.APP_ORIGIN
      ) {
        return true
      }
    } catch (error) {
      if (error instanceof HttpException) {
        throw error
      }
      this.logger.error(error)
    }

    throw new ForbiddenException()
  }
}
