// -- Imports bibliothèques --
import { HttpException, HttpStatus } from '@nestjs/common'

/** Motifs par défaut, par statut : le code stable que l'API publique renvoie quand l'erreur n'en porte pas. */
const REASONS: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'invalid_request',
  [HttpStatus.UNAUTHORIZED]: 'unauthenticated',
  [HttpStatus.FORBIDDEN]: 'forbidden',
  [HttpStatus.NOT_FOUND]: 'not_found',
  [HttpStatus.CONFLICT]: 'conflict',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'payload_too_large',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'unsupported_media_type',
  [HttpStatus.TOO_MANY_REQUESTS]: 'rate_limited',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'unavailable',
}

const MESSAGES: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'The request is not valid.',
  [HttpStatus.UNAUTHORIZED]: 'Authentication is required.',
  [HttpStatus.FORBIDDEN]: 'The token does not allow this action.',
  [HttpStatus.NOT_FOUND]: 'The resource was not found.',
  [HttpStatus.CONFLICT]: 'The request conflicts with the current state of the resource.',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'The request is too large.',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'The content type is not supported.',
  [HttpStatus.TOO_MANY_REQUESTS]: 'Too many requests.',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'The service is unavailable.',
}

export type V1ErrorBody = { error: { status: number; reason: string; message: string } }

/** Corps d'erreur uniforme de l'API publique ; `reason` est un code stable, `message` un texte pour un humain. */
export const v1ErrorBody = (status: number, reason?: string): V1ErrorBody => ({
  error: {
    status,
    reason: reason ?? REASONS[status] ?? (status >= 500 ? 'internal_error' : 'error'),
    message: MESSAGES[status] ?? (status >= 500 ? 'The server failed.' : 'The request failed.'),
  },
})

/** Corps d'une exception : le motif d'un conflit ou d'un refus nommé est conservé, le reste est neutre. */
export const v1ErrorOf = (exception: unknown): V1ErrorBody => {
  if (!(exception instanceof HttpException)) {
    return v1ErrorBody(HttpStatus.INTERNAL_SERVER_ERROR)
  }
  const response = exception.getResponse()
  const reason =
    typeof response === 'object' &&
    'reason' in response &&
    typeof response.reason === 'string' &&
    /^[a-z][a-z0-9_]{0,60}$/.test(response.reason)
      ? response.reason
      : undefined

  return v1ErrorBody(exception.getStatus(), reason)
}
