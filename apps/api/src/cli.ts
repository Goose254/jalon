// -- Imports bibliothèques --
import { NestFactory } from '@nestjs/core'

// -- Imports internes --
import { adminInvite } from './cli/admin-invite.js'
import { adminReset } from './cli/admin-reset.js'
import { CliModule } from './cli/cli.module.js'

const USAGE = 'Usage : cli admin:invite <courriel> | cli admin:reset <courriel>'

const run = async (): Promise<number> => {
  const [command, email, ...extra] = process.argv.slice(2)
  const handler =
    command === 'admin:invite' ? adminInvite : command === 'admin:reset' ? adminReset : null
  if (handler === null || email === undefined || extra.length > 0) {
    console.error(USAGE)
    return 2
  }

  const app = await NestFactory.createApplicationContext(CliModule, { logger: ['error', 'warn'] })
  try {
    return await handler(app, email, (line) => console.log(line))
  } finally {
    await app.close()
  }
}

run().then(
  (code) => {
    process.exitCode = code
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Erreur inattendue.')
    process.exitCode = 1
  },
)
