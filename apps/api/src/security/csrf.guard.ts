// -- Imports bibliothèques --
import {
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { isMcpRoute } from './mcp-route.js'
import { isOAuthRoute } from './oauth-route.js'
import { resolveMarker } from './route-markers.js'
import { isV1Route } from './v1-route.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { personalEnabled } from '../oauth/oauth-urls.js'

const SAFE_METHODS: readonly string[] = ['GET', 'HEAD']

/** Préfixe des récepteurs de webhooks : des requêtes d'un autre site, protégées par le secret de chaque lien. */
const HOOK_PREFIX = '/hooks/'

/**
 * Garde global placé avant tous les autres, routes publiques comprises : une requête qui modifie
 * l'état porte l'en-tête `X-Jalon-CSRF: 1` et une `Origin` égale à l'origine du site. Une origine
 * absente est refusée. Tout état inattendu refuse. Deux exceptions, les plus étroites possible : une route `@Public` sous
 * `/hooks/`, que des serveurs appellent sans en-tête ni origine du site, et une route de l'API publique ou du serveur
 * MCP, où aucun cookie n'est jamais accepté (seul un jeton en en-tête authentifie, un navigateur ne peut pas en joindre
 * un tout seul), et les points d'entrée du serveur d'autorisation des assistants, qui ne lisent aucun cookie de session. Le serveur MCP répond d'abord 404 à tout le monde quand il est désactivé, puis refuse (403) une
 * requête dont l'`Origin` est présente et n'est pas celle du site : un client sans navigateur n'en envoie pas.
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
      if (isMcpRoute(context)) {
        return this.checkMcp(context, request)
      }
      if (isOAuthRoute(context)) {
        return this.checkOAuth(context, request)
      }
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

  /**
   * Un point d'entrée du serveur d'autorisation : connexions personnelles désactivées, 404 ; une origine étrangère, 403 ;
   * sinon aucun en-tête CSRF, car aucune de ces routes ne lit de cookie de session et toutes sont `@Public`.
   */
  private checkOAuth(context: ExecutionContext, request: Request): boolean {
    if (!personalEnabled(this.config)) {
      throw new NotFoundException()
    }
    const origin = request.headers.origin
    if (origin !== undefined && origin !== this.config.APP_ORIGIN) {
      throw new ForbiddenException()
    }
    if (resolveMarker(context.getHandler())?.kind !== 'public') {
      throw new ForbiddenException()
    }

    return true
  }

  /** La route MCP : désactivée, 404 ; une origine étrangère, 403 ; sinon aucun en-tête CSRF, aucun cookie n'y vaut. */
  private checkMcp(context: ExecutionContext, request: Request): boolean {
    if (!this.config.MCP_ENABLED) {
      throw new NotFoundException()
    }
    const origin = request.headers.origin
    if (origin !== undefined && origin !== this.config.APP_ORIGIN) {
      throw new ForbiddenException()
    }
    if (resolveMarker(context.getHandler())?.kind !== 'authenticated') {
      throw new ForbiddenException()
    }

    return true
  }
}
