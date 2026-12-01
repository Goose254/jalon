// -- Imports bibliothèques --
import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { isMcpPath } from './mcp-route.js'
import { v1ErrorOf } from './v1-error.js'
import { fullPathOf, isV1Path } from './v1-route.js'
import {
  PENDING_EXPIRED_REASON,
  PendingExpiredException,
} from '../pending/pending-expired.exception.js'

/** Textes des refus : courts et sans détail sur le fonctionnement interne. */
export const NEUTRAL_MESSAGES: Partial<Record<number, string>> = {
  [HttpStatus.UNAUTHORIZED]: 'Authentification requise.',
  [HttpStatus.FORBIDDEN]: 'Accès refusé.',
  [HttpStatus.NOT_FOUND]: 'Introuvable.',
}

const GENERIC_MESSAGE = 'Erreur du serveur.'

/** Défi du serveur MCP : un jeton porteur statique, sans découverte OAuth (aucun serveur d'autorisation n'est offert). */
const MCP_CHALLENGE = 'Bearer realm="jalon-mcp"'

/**
 * Réponse d'erreur uniforme : un code et un texte neutre pour 401, 403, 404 et les erreurs
 * inattendues (jamais de trace ni de nom de framework). Les autres erreurs HTTP gardent leur corps. Seule
 * exception : le motif `pending_expired` d'un second facteur sans état en attente. Sous `/api/v1` et sur `/api/mcp`, toute
 * erreur prend le corps de l'API publique : `{ error: { status, reason, message } }` ; un 401 du serveur MCP porte aussi
 * l'en-tête `WWW-Authenticate`.
 */
@Catch()
export class NeutralErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(NeutralErrorFilter.name)

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>()
    const path = fullPathOf(host.switchToHttp().getRequest<Request>())
    if (isV1Path(path) || isMcpPath(path)) {
      const body = v1ErrorOf(exception)
      if (isMcpPath(path) && body.error.status === HttpStatus.UNAUTHORIZED) {
        response.setHeader('WWW-Authenticate', MCP_CHALLENGE)
      }
      if (!(exception instanceof HttpException)) {
        this.logger.error(exception)
      }
      response.status(body.error.status).json(body)
      return
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus()
      const message = NEUTRAL_MESSAGES[status]
      if (exception instanceof PendingExpiredException) {
        response
          .status(status)
          .json({ statusCode: status, message, reason: PENDING_EXPIRED_REASON })
        return
      }
      response
        .status(status)
        .json(message === undefined ? exception.getResponse() : { statusCode: status, message })
      return
    }

    this.logger.error(exception)
    response.status(500).json({ statusCode: 500, message: GENERIC_MESSAGE })
  }
}
