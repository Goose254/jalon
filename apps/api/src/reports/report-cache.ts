// -- Imports bibliothèques --
import { createHash } from 'node:crypto'

import { Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { ValkeyService } from '../valkey/valkey.service.js'

/** Durée de vie d'un rapport en cache, en secondes : seule l'expiration l'invalide. */
export const REPORT_TTL_SECONDS = 60

/** Cache court des rapports, par projet et par paramètres. Une panne du cache ne fait jamais échouer un rapport. */
@Injectable()
export class ReportCache {
  private readonly logger = new Logger(ReportCache.name)

  constructor(private readonly valkey: ValkeyService) {}

  /** Le rapport en cache, ou celui que `compute` calcule et qu'on garde. */
  async remember<T>(
    projectId: string,
    name: string,
    params: Record<string, unknown>,
    compute: () => Promise<T>,
  ): Promise<T> {
    const digest = createHash('sha256').update(JSON.stringify(params)).digest('hex').slice(0, 24)
    const key = `jalon:report:${projectId}:${name}:${digest}`
    try {
      const cached = await this.valkey.client.get(key)
      if (cached !== null) {
        return JSON.parse(cached) as T
      }
    } catch (error) {
      this.logger.warn(
        `Cache des rapports illisible : ${error instanceof Error ? error.message : 'erreur'}`,
      )
    }
    const value = await compute()
    try {
      await this.valkey.client.set(key, JSON.stringify(value), 'EX', REPORT_TTL_SECONDS)
    } catch (error) {
      this.logger.warn(
        `Cache des rapports non inscriptible : ${error instanceof Error ? error.message : 'erreur'}`,
      )
    }

    return value
  }
}
