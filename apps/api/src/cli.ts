// -- Imports bibliothèques --
import { NestFactory } from '@nestjs/core'

// -- Imports internes --
import { adminInvite } from './cli/admin-invite.js'
import { adminReset } from './cli/admin-reset.js'
import { CliModule } from './cli/cli.module.js'
import { CONFLUENCE_USAGE, parseConfluenceArgs } from './cli/import-confluence-args.js'
import { importConfluence } from './cli/import-confluence.js'
import { IMPORT_USAGE, UsageError, parseImportArgs } from './cli/import-jira-args.js'
import { importJira } from './cli/import-jira.js'
import { MAINTENANCE_USAGE, maintenanceRun, parseMaintenanceArgs } from './cli/maintenance-run.js'
import { ROTATE_USAGE, parseRotateArgs, secretsRotate } from './cli/secrets-rotate.js'
import { setupLinkCommand } from './cli/setup-link.js'

const USAGE = `Usage : cli admin:invite <courriel> | cli admin:reset <courriel> | cli setup:link\n${IMPORT_USAGE}\n${CONFLUENCE_USAGE}\n${ROTATE_USAGE}\n${MAINTENANCE_USAGE}`

const print = (line: string): void => console.log(line)

const run = async (): Promise<number> => {
  const [command, ...args] = process.argv.slice(2)
  if (command === 'import:jira') {
    let invocation
    try {
      invocation = parseImportArgs(args, process.env)
    } catch (error) {
      if (error instanceof UsageError) {
        console.error(`${error.message}\n${IMPORT_USAGE}`)

        return 2
      }
      throw error
    }
    const app = await NestFactory.createApplicationContext(CliModule, { logger: ['error', 'warn'] })
    try {
      return await importJira(app, invocation, print)
    } finally {
      await app.close()
    }
  }
  if (command === 'import:confluence') {
    let invocation
    try {
      invocation = parseConfluenceArgs(args, process.env)
    } catch (error) {
      if (error instanceof UsageError) {
        console.error(`${error.message}\n${CONFLUENCE_USAGE}`)

        return 2
      }
      throw error
    }
    const app = await NestFactory.createApplicationContext(CliModule, { logger: ['error', 'warn'] })
    try {
      return await importConfluence(app, invocation, print)
    } finally {
      await app.close()
    }
  }
  if (command === 'secrets:rotate' || command === 'maintenance:run') {
    const usage = command === 'secrets:rotate' ? ROTATE_USAGE : MAINTENANCE_USAGE
    let invocation
    try {
      invocation = command === 'secrets:rotate' ? parseRotateArgs(args) : parseMaintenanceArgs(args)
    } catch (error) {
      if (error instanceof UsageError) {
        console.error(`${error.message}\n${usage}`)

        return 2
      }
      throw error
    }
    const app = await NestFactory.createApplicationContext(CliModule, { logger: ['error', 'warn'] })
    try {
      return 'check' in invocation
        ? await secretsRotate(app, invocation, print)
        : await maintenanceRun(app, invocation, print)
    } finally {
      await app.close()
    }
  }
  if (command === 'setup:link') {
    if (args.length > 0) {
      console.error(USAGE)
      return 2
    }
    const app = await NestFactory.createApplicationContext(CliModule, { logger: ['error', 'warn'] })
    try {
      return await setupLinkCommand(app, print)
    } finally {
      await app.close()
    }
  }
  const [email, ...extra] = args
  const handler =
    command === 'admin:invite' ? adminInvite : command === 'admin:reset' ? adminReset : null
  if (handler === null || email === undefined || extra.length > 0) {
    console.error(USAGE)
    return 2
  }

  const app = await NestFactory.createApplicationContext(CliModule, { logger: ['error', 'warn'] })
  try {
    return await handler(app, email, print)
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
