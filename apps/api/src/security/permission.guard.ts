// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'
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
import type { Principal } from './principal.js'
import { guestSurfaceOf, resolveMarker } from './route-markers.js'
import type { RouteMarker } from './route-markers.js'
import { AuthzService } from '../authz/authz.service.js'
import type { Decision } from '../authz/authz.types.js'
import { ProjectRefService } from '../projects/project-ref.service.js'

const PARAMS_PREFIX = 'params.'

/**
 * Troisième garde global, qui applique le marqueur de la route. Une route sans marqueur valide est
 * refusée en 403 avec une trace d'erreur. `@RequirePermission` interroge l'évaluateur de droits : une clé
 * de projet, d'espace ou de page résout la ressource depuis le paramètre du chemin, répond 404 (le même corps
 * que pour une ressource inexistante) à qui ne peut pas la lire et 403 à qui la lit sans avoir la clé. Toute
 * erreur de l'évaluateur, ou un paramètre de ressource absent de la requête, est un refus. `@Internal` ne regarde que l'adresse de la
 * socket : les en-têtes de relais (X-Forwarded-For et autres) et `request.ip` sont ignorés. Un principal invité n'atteint
 * qu'une route `@Authenticated()` marquée `@GuestAllowed` : la garde de session l'a déjà refusé ailleurs, celle-ci le
 * refuse encore.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  private readonly logger = new Logger(PermissionGuard.name)

  constructor(
    private readonly authz: AuthzService,
    private readonly refs: ProjectRefService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      if (context.getType() !== 'http') {
        throw new ForbiddenException()
      }
      const marker = resolveMarker(context.getHandler())
      const principal = principalOf(context.switchToHttp().getRequest<Request>())
      if (
        principal?.guest === true &&
        (marker?.kind !== 'authenticated' || guestSurfaceOf(context.getHandler()) === null)
      ) {
        throw new ForbiddenException()
      }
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
    switch (await this.decide(request, principal, marker)) {
      case 'allow':
        return
      case 'hidden':
        throw new NotFoundException()
      default:
        throw new ForbiddenException()
    }
  }

  private decide(
    request: Request,
    principal: Principal,
    marker: Extract<RouteMarker, { kind: 'permission' }>,
  ): Promise<Decision> {
    const { project, space, page, projectRef, ticketRef } = marker.options
    if (projectRef !== undefined || ticketRef !== undefined) {
      return this.decideByRef(request, principal, marker.key, { projectRef, ticketRef })
    }
    if (space !== undefined) {
      return this.authz.checkSpace(principal, marker.key, {
        spaceId: this.paramOf(request, space),
      })
    }
    if (page !== undefined) {
      return this.authz.checkPage(principal, marker.key, { pageId: this.paramOf(request, page) })
    }

    return this.authz.check(
      principal,
      marker.key,
      project === undefined ? undefined : { projectId: this.paramOf(request, project) },
    )
  }

  /**
   * Projet désigné par sa clé ou son identifiant, ou par la clé d'un ticket : un projet qui n'existe pas est caché,
   * comme un projet illisible.
   */
  private async decideByRef(
    request: Request,
    principal: Principal,
    key: PermissionKey,
    refs: { projectRef: string | undefined; ticketRef: string | undefined },
  ): Promise<Decision> {
    const projectId =
      refs.ticketRef !== undefined
        ? await this.refs.projectOfTicket(this.paramOf(request, refs.ticketRef))
        : await this.refs.projectOf(this.paramOf(request, refs.projectRef as string))

    return projectId === null ? 'hidden' : this.authz.check(principal, key, { projectId })
  }

  /** La valeur du paramètre du chemin que désigne l'indication ; un refus si elle manque. */
  private paramOf(request: Request, source: string): string {
    const value: unknown = request.params[source.slice(PARAMS_PREFIX.length)]
    if (typeof value !== 'string' || value === '') {
      this.logger.error(`Paramètre de ressource absent : ${source}`)
      throw new ForbiddenException()
    }

    return value
  }
}
