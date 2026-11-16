// -- Imports bibliothèques --
import { Logger } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'

// -- Imports internes --
import { AppModule } from './app.module.js'
import { configureApp } from './app.setup.js'
import { APP_CONFIG } from './config/config.module.js'
import type { Env } from './config/env.js'
import { PrismaService } from './database/prisma.service.js'
import { checkSchema } from './database/schema-check.js'

const bootstrap = async (): Promise<void> => {
  const app = await NestFactory.create(AppModule)
  configureApp(app)

  // Les migrations ne s'appliquent que par la commande migrate : une base qui ne correspond pas à l'image la rend
  // inutilisable, donc on refuse de l'écouter.
  await app.init()
  const mismatch = await checkSchema(app.get(PrismaService))
  if (mismatch !== null) {
    new Logger('Bootstrap').error(mismatch)
    await app.close()
    process.exitCode = 1
    return
  }

  const config = app.get<Env>(APP_CONFIG)
  await app.listen(config.API_PORT)
  new Logger('Bootstrap').log(`API à l'écoute sur le port ${config.API_PORT}`)
}

void bootstrap()
