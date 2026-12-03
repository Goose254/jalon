// -- Imports bibliothèques --
import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common'

// -- Imports internes --
import { OutboxRepo } from './outbox.repo.js'
import type { ClaimedOutboxRow, OutboxListener } from './outbox.types.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

const POLL_MS = 2_000
/** Une ligne prise depuis plus longtemps que cela est reprise : le processus qui la traitait s'est arrêté. */
export const LEASE_MS = 60_000
/** Au bout de ce nombre d'essais, une ligne est mise de côté. */
export const MAX_ATTEMPTS = 10
const BASE_BACKOFF_MS = 5_000
const MAX_BACKOFF_MS = 10 * 60_000

/** Délai avant le prochain essai après le `attempts`-ième échec : il double à chaque fois, plafonné. */
export const backoffMs = (attempts: number): number =>
  Math.min(BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1), MAX_BACKOFF_MS)

/**
 * Le répartiteur de l'outbox : il remet chaque changement écrit aux écouteurs enregistrés, dans l'ordre par projet, puis
 * le marque remis. Un écouteur qui échoue fait réessayer la ligne avec un délai croissant ; après `MAX_ATTEMPTS` essais
 * elle est mise de côté, avec un code court. Il tourne dans le processus de l'API : il reprend au démarrage ce qu'un
 * processus précédent a laissé, `wake` le réveille juste après une écriture et un passage périodique rattrape le reste.
 * Il s'arrête proprement à l'arrêt ; en test il ne démarre pas, les tests appellent `runOnce` ou `drain`.
 */
@Injectable()
export class OutboxDispatcher implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxDispatcher.name)
  private readonly listeners: OutboxListener[] = []
  private timer: NodeJS.Timeout | null = null
  private running: Promise<void> | null = null
  private rerun = false
  private stopped = false

  constructor(
    private readonly rows: OutboxRepo,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  /** Ajoute un écouteur ; il reçoit chaque ligne au moins une fois. */
  register(listener: OutboxListener): void {
    this.listeners.push(listener)
  }

  onApplicationBootstrap(): void {
    if (this.live) {
      this.schedule(0)
    }
  }

  /** Vrai quand la boucle a lieu d'être : hors test, et avec au moins un écouteur (pas dans un processus de commande). */
  private get live(): boolean {
    return this.config.NODE_ENV !== 'test' && this.listeners.length > 0
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    await this.running
  }

  /** Demande un passage tout de suite (appelé après la validation d'une écriture) ; sans effet en test. */
  wake(): void {
    if (!this.live || this.stopped) {
      return
    }
    if (this.running !== null) {
      this.rerun = true

      return
    }
    this.schedule(0)
  }

  /** Remet au plus une ligne prête ; faux quand il n'y en avait aucune. */
  async runOnce(now: Date = new Date()): Promise<boolean> {
    // Sans écouteur, rien ne se remet : les lignes restent pour l'API.
    if (this.listeners.length === 0) {
      return false
    }
    const row = await this.rows.claim(now, LEASE_MS)
    if (row === null) {
      return false
    }
    try {
      await this.deliver(row)
      await this.rows.markProcessed(row.id, new Date())
    } catch {
      this.logger.warn(`Outbox row ${row.id} failed, attempt ${row.attempts}`)
      const parked = row.attempts >= MAX_ATTEMPTS
      await this.rows.markFailed(
        row.id,
        'listener_failed',
        parked ? null : new Date(now.getTime() + backoffMs(row.attempts)),
        new Date(),
      )
    }

    return true
  }

  /** Remet les lignes prêtes jusqu'à épuisement (ou `max`) ; rend leur nombre. */
  async drain(max = 1_000, now: Date = new Date()): Promise<number> {
    let count = 0
    while (count < max && (await this.runOnce(now))) {
      count += 1
    }

    return count
  }

  private async deliver(row: ClaimedOutboxRow): Promise<void> {
    for (const listener of this.listeners) {
      await listener(row.event, { id: row.id, seq: row.seq, createdAt: row.createdAt })
    }
  }

  private schedule(delay: number): void {
    if (this.stopped) {
      return
    }
    if (this.timer !== null) {
      clearTimeout(this.timer)
    }
    this.timer = setTimeout(() => {
      this.timer = null
      this.rerun = false
      this.running = this.tick().finally(() => {
        this.running = null
        this.schedule(this.rerun ? 0 : POLL_MS)
      })
    }, delay)
  }

  private async tick(): Promise<void> {
    try {
      await this.drain(100)
    } catch {
      this.logger.warn('Outbox dispatcher tick failed')
    }
  }
}
