// -- Imports bibliothèques --
import { createParamDecorator, UnauthorizedException } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

/** La connexion d'assistant par laquelle une personne appelle le serveur MCP. */
export type PrincipalConnection = {
  id: string
  /** Identifiant OAuth du client, déclaré par l'application. */
  clientId: string
  /** Nom déclaré par l'application, jamais vérifié. */
  clientName: string | null
  /** Ce que la personne a permis : la lecture seule, ou la lecture et l'écriture. */
  access: 'read' | 'write'
}

/**
 * Identité de l'appelant, posée sur la requête par le garde de session. Pour une requête de l'API publique, `userId`
 * est le compte de service, `sessionId` est vide et `tokenId` désigne le jeton présenté. Pour une connexion
 * d'assistant sur le serveur MCP, `userId` est la personne, `sessionId` est vide et `connection` désigne la connexion.
 */
export type Principal = {
  userId: string
  sessionId: string
  isInstanceAdmin: boolean
  tokenId?: string
  connection?: PrincipalConnection
  /** Vrai pour un compte invité : il n'atteint que les routes marquées `@GuestAllowed`. */
  guest?: boolean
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
