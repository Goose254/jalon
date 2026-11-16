// -- Imports bibliothèques --
import { HttpStatus, Injectable } from '@nestjs/common'
import type { OnApplicationBootstrap } from '@nestjs/common'
import { HttpAdapterHost } from '@nestjs/core'
import type { Application, Request, Response } from 'express'

// -- Imports internes --
import { NEUTRAL_MESSAGES } from './neutral-error.filter.js'

/**
 * Nest ne traite les chemins inconnus que sous le préfixe global : ailleurs, Express répondrait par sa
 * page d'erreur HTML. Ce dernier maillon, posé une fois les routes enregistrées, répond comme partout ailleurs.
 */
@Injectable()
export class NotFoundFallback implements OnApplicationBootstrap {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  onApplicationBootstrap(): void {
    const express = this.adapterHost.httpAdapter.getInstance() as Application
    express.use((_request: Request, response: Response) => {
      response
        .status(HttpStatus.NOT_FOUND)
        .json({ statusCode: HttpStatus.NOT_FOUND, message: NEUTRAL_MESSAGES[HttpStatus.NOT_FOUND] })
    })
  }
}
