// -- Imports bibliothèques --
import {
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { isLoopbackAddress } from './loopback.js'
import { principalOf } from './principal.js'
import { resolveMarker } from './route-markers.js'
import type { RouteMarker } from './route-markers.js'
import { AuthzService } from '../authz/authz.service.js'
import type { ProjectResource } from '../authz/authz.types.js'

const PARAMS_PREFIX = 'params.'

/**
 * Troisième garde global, qui applique le marqueur de la route. Une route sans marqueur valide est
 * refusée en 403 avec une trace d'erreur. `@RequirePermission` interroge l'évaluateur de droits : une clé
 * de projet résout le projet depuis le paramètre du chemin, répond 404 (le même corps que pour un projet
 * inexistant) à qui ne peut pas le lire et 403 à qui le lit sans avoir la clé. Toute erreur de l'évaluateur,
 * ou un paramètre de projet absent de la requête, est un refus. `@Internal` ne regarde que l'adresse de la
 * socket : les en-têtes de relais (X-Forwarded-For et autres) et `request.ip` sont ignorés.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  private readonly logger = new Logger(PermissionGuard.name)

  constructor(private readonly authz: AuthzService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      if (context.getType() !== 'http') {
        throw new ForbiddenException()
      }
      const marker = resolveMarker(context.getHandler())
      switch (marker?.kind) {
        case 'public':
        case 'authenticated':
          return true
        case 'internal':
          if (
            isLoopbackAddress(context.switchToHttp().getRequest<Request>().socket.remoteAddress)
          ) {
            return true
          }
          throw new UnauthorizedException()
        case 'permission':
          await this.authorize(context.switchToHttp().getRequest<Request>(), marker)
          return true
        default:
          this.logger.error(
            `Route sans marqueur valide : ${context.getClass().name}.${context.getHandler().name}`,
          )
          throw new ForbiddenException()
      }
    } catch (error) {
      if (error instanceof HttpException) {
        throw error
      }
      this.logger.error(error)
      throw new ForbiddenException()
    }
  }

  private async authorize(
    request: Request,
    marker: Extract<RouteMarker, { kind: 'permission' }>,
  ): Promise<void> {
    const principal = principalOf(request)
    if (principal === undefined) {
      throw new ForbiddenException()
    }
    switch (await this.authz.check(principal, marker.key, this.projectOf(request, marker))) {
      case 'allow':
        return
      case 'hidden':
        throw new NotFoundException()
      default:
        throw new ForbiddenException()
    }
  }

  /** Le projet visé par la route : `undefined` pour une clé d'instance, un refus si le paramètre manque. */
  private projectOf(
    request: Request,
    marker: Extract<RouteMarker, { kind: 'permission' }>,
  ): ProjectResource | undefined {
    const source = marker.options.project
    if (source === undefined) {
      return undefined
    }
    const projectId: unknown = request.params[source.slice(PARAMS_PREFIX.length)]
    if (typeof projectId !== 'string' || projectId === '') {
      this.logger.error(`Paramètre de projet absent : ${source}`)
      throw new ForbiddenException()
    }

    return { projectId }
  }
}
