// -- Imports bibliothèques --
import { Logger } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'

// -- Imports internes --
import { AppModule } from './app.module.js'
import { configureApp } from './app.setup.js'
import { APP_CONFIG } from './config/config.module.js'
import type { Env } from './config/env.js'

const bootstrap = async (): Promise<void> => {
  const app = await NestFactory.create(AppModule)
  configureApp(app)

  const config = app.get<Env>(APP_CONFIG)
  await app.listen(config.API_PORT)
  new Logger('Bootstrap').log(`API à l'écoute sur le port ${config.API_PORT}`)
}

void bootstrap()
