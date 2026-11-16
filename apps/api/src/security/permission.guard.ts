// -- Imports bibliothèques --
import {
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { isLoopbackAddress } from './loopback.js'
import { principalOf } from './principal.js'
import { resolveMarker } from './route-markers.js'

const INSTANCE_KEY_PREFIX = 'instance.'

/**
 * Troisième garde global, qui applique le marqueur de la route. Une route sans marqueur valide est
 * refusée en 403 avec une trace d'erreur ; `@RequirePermission` n'est accordé qu'à l'administrateur
 * de l'instance et seulement pour une clé `instance.*`, toute autre clé étant refusée tant qu'aucun
 * évaluateur de rôles n'existe. `@Internal` ne regarde que l'adresse de la socket : les
 * en-têtes de relais (X-Forwarded-For et autres) et `request.ip` sont ignorés.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  private readonly logger = new Logger(PermissionGuard.name)

  canActivate(context: ExecutionContext): boolean {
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
          if (
            marker.key.startsWith(INSTANCE_KEY_PREFIX) &&
            principalOf(context.switchToHttp().getRequest<Request>())?.isInstanceAdmin === true
          ) {
            return true
          }
          throw new ForbiddenException()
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
}
