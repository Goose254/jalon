// -- Imports bibliothèques --
import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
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

/**
 * Réponse d'erreur uniforme : un code et un texte neutre pour 401, 403, 404 et les erreurs
 * inattendues (jamais de trace ni de nom de framework). Les autres erreurs HTTP gardent leur corps. Seule
 * exception : le motif `pending_expired` d'un second facteur sans état en attente. Sous `/api/v1`, toute erreur prend le
 * corps de l'API publique : `{ error: { status, reason, message } }`.
 */
@Catch()
export class NeutralErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(NeutralErrorFilter.name)

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>()
    if (isV1Path(fullPathOf(host.switchToHttp().getRequest<Request>()))) {
      const body = v1ErrorOf(exception)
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
