// -- Imports bibliothèques --
import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnModuleDestroy } from '@nestjs/common'
import { Redis } from 'ioredis'

// -- Imports internes --
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

/** Connexion à Valkey (protocole Redis), ouverte à la première commande. */
@Injectable()
export class ValkeyService implements OnModuleDestroy {
  private readonly logger = new Logger(ValkeyService.name)
  readonly client: Redis

  constructor(@Inject(APP_CONFIG) config: Env) {
    this.client = new Redis(config.VALKEY_URL, { lazyConnect: true, maxRetriesPerRequest: 1 })
    // Sans écouteur, une coupure de connexion lèverait un événement d'erreur non géré.
    this.client.on('error', (error: Error): void => this.logger.error(error.message))
  }

  onModuleDestroy(): void {
    this.client.disconnect()
  }

  /** Échoue si Valkey ne répond pas. */
  async ping(): Promise<void> {
    await this.client.ping()
  }
}
