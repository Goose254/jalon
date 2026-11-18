// -- Imports bibliothèques --
import { createParamDecorator, UnauthorizedException } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

/**
 * Identité de l'appelant, posée sur la requête par le garde de session. Pour une requête de l'API publique, `userId`
 * est le compte de service, `sessionId` est vide et `tokenId` désigne le jeton présenté.
 */
export type Principal = {
  userId: string
  sessionId: string
  isInstanceAdmin: boolean
  tokenId?: string
}

export type PrincipalRequest = Request & { principal?: Principal }

/** Principal de la requête, ou `undefined` quand le garde de session n'en a pas posé. */
export const principalOf = (request: Request): Principal | undefined =>
  (request as PrincipalRequest).principal

/** Paramètre de gestionnaire : le principal ; sans principal (état inattendu), la requête est refusée en 401. */
export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Principal => {
    const principal = principalOf(context.switchToHttp().getRequest<Request>())
    if (principal === undefined) {
      throw new UnauthorizedException()
    }

    return principal
  },
)
