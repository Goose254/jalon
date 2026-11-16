// -- Imports bibliothèques --
import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import type { Response } from 'express'

// -- Imports internes --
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
 * exception : le motif `pending_expired` d'un second facteur sans état en attente.
 */
@Catch()
export class NeutralErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(NeutralErrorFilter.name)

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>()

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
