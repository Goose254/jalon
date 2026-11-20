// -- Imports bibliothèques --
import { constants } from 'node:fs'
import { access, statfs } from 'node:fs/promises'
import { connect } from 'node:net'
import { dirname, resolve } from 'node:path'

import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import {
  CHECK_TIMEOUT_MS,
  DEAD_WARN_ABOVE,
  STORAGE_MIN_FREE_BYTES,
  STUCK_FAIL_ABOVE,
  STUCK_PENDING_AFTER_MS,
  STUCK_PROCESSING_AFTER_MS,
} from './monitoring.constants.js'
import { MonitoringRepo } from './monitoring.repo.js'
import type { CheckState } from './monitoring.types.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { PrismaService } from '../database/prisma.service.js'
import { checkSchema } from '../database/schema-check.js'
import { MailConfigService } from '../mail/mail-config.service.js'
import { ValkeyService } from '../valkey/valkey.service.js'

const DEFAULT_SMTP_PORT = { 'smtp:': 25, 'smtps:': 465 } as const

/** Hôte et port d'une adresse `smtp://` ou `smtps://`. */
const smtpTarget = (address: string): { host: string; port: number } => {
  const url = new URL(address)

  return {
    host: url.hostname,
    port:
      url.port === ''
        ? DEFAULT_SMTP_PORT[url.protocol as keyof typeof DEFAULT_SMTP_PORT]
        : Number(url.port),
  }
}

/** Ouvre une connexion TCP et la referme aussitôt : le serveur répond, rien n'est envoyé. */
const reachable = (host: string, port: number): Promise<boolean> =>
  new Promise((done) => {
    const socket = connect({ host, port, timeout: CHECK_TIMEOUT_MS })
    socket.once('connect', () => {
      socket.destroy()
      done(true)
    })
    socket.once('timeout', () => {
      socket.destroy()
      done(false)
    })
    socket.once('error', () => done(false))
  })

/** Les vérifications elles-mêmes, une par méthode. Une erreur levée vaut `fail` : le service s'en charge. */
@Injectable()
export class MonitoringProbes {
  constructor(
    private readonly prisma: PrismaService,
    private readonly valkey: ValkeyService,
    private readonly repo: MonitoringRepo,
    private readonly mailConfig: MailConfigService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  async database(): Promise<CheckState> {
    await this.prisma.ping()

    return 'ok'
  }

  async valkeyCheck(): Promise<CheckState> {
    await this.valkey.ping()

    return 'ok'
  }

  async migrations(): Promise<CheckState> {
    return (await checkSchema(this.prisma)) === null ? 'ok' : 'fail'
  }

  /** `warn` sans serveur de courrier réglé (environnement ou réglages) ; sinon le serveur doit accepter une connexion. */
  async mail(): Promise<CheckState> {
    const route = await this.mailConfig.route()
    if (route === null) {
      return 'warn'
    }
    const target = route.source === 'database' ? route : smtpTarget(route.url)

    return (await reachable(target.host, target.port)) ? 'ok' : 'fail'
  }

  /** Le dossier des pièces jointes s'écrit, et il reste de la place. */
  async storage(): Promise<CheckState> {
    const root = resolve(this.config.ATTACHMENTS_PATH)
    let target = root
    try {
      await access(root, constants.W_OK)
    } catch {
      // Le dossier se crée au premier dépôt : son parent doit alors s'écrire.
      target = dirname(root)
      await access(target, constants.W_OK)
    }
    const stats = await statfs(target)

    return stats.bavail * stats.bsize < STORAGE_MIN_FREE_BYTES ? 'warn' : 'ok'
  }

  /** `warn` au-delà de quelques éléments abandonnés ou en retard, `fail` quand le retard s'accumule. */
  async queues(now: Date = new Date()): Promise<CheckState> {
    const { dead, stuck } = await this.repo.queueBacklog(
      new Date(now.getTime() - STUCK_PENDING_AFTER_MS),
      new Date(now.getTime() - STUCK_PROCESSING_AFTER_MS),
    )
    if (stuck > STUCK_FAIL_ABOVE) {
      return 'fail'
    }

    return stuck > 0 || dead > DEAD_WARN_ABOVE ? 'warn' : 'ok'
  }
}
