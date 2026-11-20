// -- Imports bibliothèques --
import { constants } from 'node:fs'
import { access, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

import type { CheckStatus, SetupCheck } from '@jalon/shared'
import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { PrismaService } from '../database/prisma.service.js'
import { checkSchema } from '../database/schema-check.js'
import { MailConfigService } from '../mail/mail-config.service.js'

/** Clés d'exemple publiées avec le dépôt ou les tests : une instance qui les garde chiffre avec une clé connue de tous. */
const KNOWN_EXAMPLE_KEYS: readonly string[] = [
  'e73ugrFHxcG711QAjwtVW4AkFB0zHzepxLWzhTFuhyk=',
  Buffer.alloc(32, 7).toString('base64'),
]

/** Une clé faite d'un seul octet répété n'a pas été tirée au hasard. */
const isWeakKey = (key: string): boolean => {
  const bytes = Buffer.from(key, 'base64')

  return KNOWN_EXAMPLE_KEYS.includes(key) || bytes.every((byte) => byte === bytes[0])
}

/** Les contrôles que le serveur fait seul ; l'adresse du navigateur et l'heure se comparent dans le navigateur. */
@Injectable()
export class SetupChecksService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly prisma: PrismaService,
    private readonly mail: MailConfigService,
  ) {}

  async run(): Promise<SetupCheck[]> {
    const production = this.config.NODE_ENV === 'production'
    const worse: CheckStatus = production ? 'failure' : 'warning'
    const key = this.config.APP_ENCRYPTION_KEY

    return [
      {
        id: 'https',
        status: new URL(this.config.APP_ORIGIN).protocol === 'https:' ? 'ok' : worse,
      },
      {
        id: 'encryptionKey',
        status: key === undefined || isWeakKey(key) ? worse : 'ok',
      },
      { id: 'mail', status: (await this.mail.route()) === null ? 'warning' : 'ok' },
      { id: 'migrations', status: (await checkSchema(this.prisma)) === null ? 'ok' : 'failure' },
      { id: 'attachments', status: (await this.attachmentsWritable()) ? 'ok' : 'failure' },
    ]
  }

  private async attachmentsWritable(): Promise<boolean> {
    const root = resolve(this.config.ATTACHMENTS_PATH)
    try {
      await mkdir(root, { recursive: true })
      await access(root, constants.W_OK)

      return true
    } catch {
      return false
    }
  }
}
