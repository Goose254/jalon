/*
 * Réévaluation des connexions ouvertes. Un compte dont les droits, la session ou le statut changent est annoncé sur
 * un canal Valkey ; ses connexions sont réévaluées aussitôt (les annonces voisines sont regroupées). Une réévaluation
 * périodique de toutes les connexions rattrape une annonce perdue et une session qui expire d'elle-même.
 */

// -- Imports bibliothèques --
import { COLLAB_CLOSE } from '@jalon/shared'
import { Injectable, Logger } from '@nestjs/common'
import type { Redis } from 'ioredis'

// -- Imports internes --
import { CollabAccessService } from './collab-access.service.js'
import { CollabConnections } from './collab-connections.js'
import { REEVALUATE_DELAY_MS, SWEEP_INTERVAL_MS } from './collab.constants.js'
import type { LiveConnection } from './collab.types.js'
import { REVOCATION_ALL, REVOCATION_CHANNEL } from '../valkey/revocation.js'
import { ValkeyService } from '../valkey/valkey.service.js'

/** Connexions réévaluées en parallèle : borne la charge sur la base après une annonce générale. */
const BATCH = 16

@Injectable()
export class CollabRevocationService {
  private readonly logger = new Logger(CollabRevocationService.name)
  private subscriber: Redis | null = null
  private sweepTimer: NodeJS.Timeout | null = null
  private delayTimer: NodeJS.Timeout | null = null
  private pending = new Set<string>()
  private running: Promise<void> = Promise.resolve()
  private stopped = false
  private count = 0

  constructor(
    private readonly valkey: ValkeyService,
    private readonly connections: CollabConnections,
    private readonly access: CollabAccessService,
  ) {}

  /** Numéro de la dernière annonce reçue : une connexion qui s'ouvre le compare au sien. */
  get sequence(): number {
    return this.count
  }

  /** S'abonne au canal et lance la réévaluation périodique. */
  async start(): Promise<void> {
    this.stopped = false
    this.sweepTimer = setInterval(() => this.announce(REVOCATION_ALL), SWEEP_INTERVAL_MS)
    this.sweepTimer.unref()
    const subscriber = this.valkey.client.duplicate()
    subscriber.on('error', (error: Error) => this.logger.error(error.message))
    subscriber.on('message', (_channel: string, scope: string) => this.announce(scope))
    this.subscriber = subscriber
    try {
      await subscriber.subscribe(REVOCATION_CHANNEL)
    } catch (error) {
      // Sans abonnement, la réévaluation périodique reste le filet.
      this.logger.error(error instanceof Error ? error.message : 'abonnement impossible')
    }
  }

  /** Arrête les minuteurs et ferme l'abonnement ; une réévaluation en cours se termine. */
  async stop(): Promise<void> {
    this.stopped = true
    if (this.sweepTimer !== null) {
      clearInterval(this.sweepTimer)
      this.sweepTimer = null
    }
    if (this.delayTimer !== null) {
      clearTimeout(this.delayTimer)
      this.delayTimer = null
    }
    this.subscriber?.disconnect()
    this.subscriber = null
    await this.running
  }

  /** Réévalue une connexion : la ferme (4401 ou 4403) ou, quand elle perd l'édition, la ferme avec le code de reconnexion en lecture. */
  async reevaluate(live: LiveConnection): Promise<void> {
    if (live.closing) {
      return
    }
    try {
      const verdict = await this.access.evaluate(live)
      if (verdict.kind === 'closed') {
        this.connections.close(live, verdict.code, verdict.reason)
      } else if (!verdict.canEdit && !live.readOnly) {
        live.readOnly = true
        this.connections.close(live, COLLAB_CLOSE.readOnlyRequired, 'edit-revoked')
      }
    } catch (error) {
      // Panne de la base ou de Valkey : la connexion reste, la réévaluation suivante la reprend.
      this.logger.error(error instanceof Error ? error.message : 'réévaluation impossible')
    }
  }

  /** Une annonce : tous les comptes (`*`) ou un seul. */
  private announce(scope: string): void {
    if (this.stopped) {
      return
    }
    this.count += 1
    this.pending.add(scope)
    if (this.delayTimer === null) {
      this.delayTimer = setTimeout(() => {
        this.delayTimer = null
        this.running = this.running.then(() => this.run())
      }, REEVALUATE_DELAY_MS)
      this.delayTimer.unref()
    }
  }

  private async run(): Promise<void> {
    const scopes = this.pending
    this.pending = new Set<string>()
    const all = scopes.has(REVOCATION_ALL)
    const targets = this.connections.all().filter((live) => all || scopes.has(live.userId))
    for (let index = 0; index < targets.length; index += BATCH) {
      await Promise.all(targets.slice(index, index + BATCH).map((live) => this.reevaluate(live)))
    }
  }
}
