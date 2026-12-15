// -- Imports bibliothèques --
import { containsNul } from '@jalon/shared'
import { BadRequestException } from '@nestjs/common'
import type { Request } from 'express'
import type { ZodType } from 'zod'

// -- Imports internes --
import type { Env } from '../config/env.js'
import { clientAddress } from '../security/client-address.js'

const USER_AGENT_MAX = 200

export type RequestOrigin = {
  ip: string | null
  userAgent: string | null
}

/** Adresse du client (selon `TRUSTED_PROXY_HOPS`) et agent utilisateur tronqué, pour la session et l'audit. */
export const originOf = (
  request: Request,
  config: Pick<Env, 'TRUSTED_PROXY_HOPS'>,
): RequestOrigin => {
  const agent = request.headers['user-agent']

  return {
    ip: clientAddress(request, config.TRUSTED_PROXY_HOPS),
    userAgent: typeof agent === 'string' ? agent.slice(0, USER_AGENT_MAX) : null,
  }
}

/** Corps de requête conforme au schéma, sinon une 400 sans écho de la valeur reçue. */
export const parseBody = <T>(schema: ZodType<T>, body: unknown): T => {
  const result = containsNul(body) ? null : schema.safeParse(body)
  if (result === null || !result.success) {
    throw new BadRequestException('Requête invalide.')
  }

  return result.data
}
