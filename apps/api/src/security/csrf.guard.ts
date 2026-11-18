// -- Imports bibliothèques --
import { ForbiddenException, HttpException, Inject, Injectable, Logger } from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { resolveMarker } from './route-markers.js'
import { isV1Route } from './v1-route.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

const SAFE_METHODS: readonly string[] = ['GET', 'HEAD']

/** Préfixe des récepteurs de webhooks : des requêtes d'un autre site, protégées par le secret de chaque lien. */
const HOOK_PREFIX = '/hooks/'

/**
 * Garde global placé avant tous les autres, routes publiques comprises : une requête qui modifie
 * l'état porte l'en-tête `X-Jalon-CSRF: 1` et une `Origin` égale à l'origine du site. Une origine
 * absente est refusée. Tout état inattendu refuse. Deux exceptions, les plus étroites possible : une route `@Public` sous
 * `/hooks/`, que des serveurs appellent sans en-tête ni origine du site, et une route de l'API publique, où aucun
 * cookie n'est jamais accepté (seul un jeton en en-tête authentifie, un navigateur ne peut pas en joindre un tout seul).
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
      const marker = resolveMarker(context.getHandler())
      if (
        isV1Route(context) &&
        (marker?.kind === 'permission' || marker?.kind === 'authenticated')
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
