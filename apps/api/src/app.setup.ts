// -- Imports bibliothèques --
import type { INestApplication } from '@nestjs/common'
import type { Application } from 'express'
import helmet from 'helmet'

/** Réglages communs à l'application de production et à celles des tests. */
export const configureApp = (app: INestApplication): void => {
  // /healthz reste hors du préfixe : il sert au conteneur, pas au routeur public.
  app.setGlobalPrefix('api', { exclude: ['healthz'] })
  app.enableShutdownHooks()

  const express = app.getHttpAdapter().getInstance() as Application
  express.disable('x-powered-by')
  // Aucun relais n'est cru : l'adresse du client est celle de la socket.
  express.set('trust proxy', false)
  app.use(helmet())
}
