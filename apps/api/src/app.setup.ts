// -- Imports bibliothèques --
import { RequestMethod } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import type { Application } from 'express'
import helmet from 'helmet'

// -- Imports internes --
import { requestScope } from './authz/narrowing.js'
import { readHookBody } from './gitlab/hooks/hook-body.js'

/** Réglages communs à l'application de production et à celles des tests. */
export const configureApp = (app: INestApplication): void => {
  // /healthz reste hors du préfixe : il sert au conteneur, pas au routeur public. Le récepteur des webhooks GitLab aussi :
  // le proxy de production route /hooks vers l'API. Les documents de découverte OAuth vivent à la racine du site, où
  // les clients MCP les cherchent ; le proxy route ces trois chemins exacts, et rien d'autre sous /.well-known.
  app.setGlobalPrefix('api', {
    exclude: [
      'healthz',
      { path: 'hooks/gitlab/:linkId', method: RequestMethod.POST },
      { path: '.well-known/oauth-protected-resource/api/mcp', method: RequestMethod.GET },
      { path: '.well-known/oauth-protected-resource', method: RequestMethod.GET },
      { path: '.well-known/oauth-authorization-server', method: RequestMethod.GET },
    ],
  })
  app.enableShutdownHooks()

  const express = app.getHttpAdapter().getInstance() as Application
  express.disable('x-powered-by')
  // Aucun relais n'est cru : l'adresse du client est celle de la socket.
  express.set('trust proxy', false)
  app.use(helmet())
  // Contexte de requête : la restriction d'un jeton d'API y est posée par l'authentification et lue par l'évaluateur de droits.
  app.use(requestScope)
  // Avant l'analyseur JSON : le corps d'un webhook est lu en flux avec son propre plafond.
  app.use('/hooks', readHookBody)
}
