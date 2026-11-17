/*
 * Lecture du corps des webhooks GitLab. Elle passe avant l'analyseur JSON de l'application, dont la limite est faite
 * pour des formulaires : une charge de push dépasse vite 100 Ko. Le corps est lu en flux et la lecture s'arrête dès que
 * le plafond est franchi ; l'analyseur voit ensuite une requête déjà lue et la laisse passer.
 */

// -- Imports bibliothèques --
import { Buffer } from 'node:buffer'

import type { NextFunction, Request, Response } from 'express'

/** Plafond du corps d'un webhook : 1 Mo. */
export const HOOK_BODY_MAX_BYTES = 1024 * 1024

export type HookRequest = Request & { hookBody?: Buffer }

/** Répond 413 et ferme la connexion : le reste du corps est écarté sans être gardé. */
const tooLarge = (response: Response): void => {
  response
    .status(413)
    .set('Connection', 'close')
    .json({ statusCode: 413, message: 'Corps trop volumineux.' })
}

/** Middleware des chemins `/hooks` : pose le corps brut sur `request.hookBody`, ou répond 413 au-delà du plafond. */
export const readHookBody = (request: Request, response: Response, next: NextFunction): void => {
  if (request.method !== 'POST') {
    next()
    return
  }
  const declared = Number(request.headers['content-length'] ?? 0)
  if (declared > HOOK_BODY_MAX_BYTES) {
    tooLarge(response)
    return
  }
  const chunks: Buffer[] = []
  let size = 0
  let refused = false
  request.on('data', (chunk: Buffer) => {
    if (refused) {
      return
    }
    size += chunk.length
    if (size > HOOK_BODY_MAX_BYTES) {
      refused = true
      chunks.length = 0
      tooLarge(response)
      return
    }
    chunks.push(chunk)
  })
  request.on('end', () => {
    if (!refused) {
      ;(request as HookRequest).hookBody = Buffer.concat(chunks)
      next()
    }
  })
  request.on('error', () => {
    if (!refused) {
      refused = true
      response.status(400).json({ statusCode: 400, message: 'Requête invalide.' })
    }
  })
}
