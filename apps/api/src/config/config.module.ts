// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { parseEnv } from './env.js'

/** Jeton d'injection de la configuration validée (type Env). */
export const APP_CONFIG = Symbol('APP_CONFIG')

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => parseEnv(process.env) }],
  exports: [APP_CONFIG],
})
export class ConfigModule {}
