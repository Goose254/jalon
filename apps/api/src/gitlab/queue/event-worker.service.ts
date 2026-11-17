// -- Imports bibliothèques --
import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common'

// -- Imports internes --
import { EventRepo } from './event.repo.js'
import type { ClaimedEvent } from './event.types.js'
import { APP_CONFIG } from '../../config/config.module.js'
import type { Env } from '../../config/env.js'
import { GitlabRequestError, GitlabShapeError } from '../client/gitlab-errors.js'
import { EventDispatcher } from '../events/event-dispatcher.service.js'
import { LinkRepo } from '../links/link.repo.js'

const POLL_MS = 2_000
const MAX_ATTEMPTS = 6
const BASE_BACKOFF_MS = 30_000
const MAX_BACKOFF_MS = 60 * 60_000
/** Un événement pris depuis plus longtemps que cela est repris : son worker s'est arrêté en route. */
const STALE_AFTER_MS = 10 * 60_000
const KEEP_DONE_MS = 14 * 24 * 60 * 60_000
const PRUNE_EVERY_MS = 60 * 60_000

/** Délai avant le prochain essai après le `attempts`-ième échec : il double à chaque fois, plafonné. */
export const backoffMs = (attempts: number): number =>
  Math.min(BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1), MAX_BACKOFF_MS)

/** Code court d'une erreur de traitement : jamais un morceau de la charge. */
export const errorCodeOf = (error: unknown): string => {
  if (error instanceof GitlabShapeError) {
    return 'shape'
  }
  if (error instanceof GitlabRequestError) {
    return `gitlab_${error.failure}`
  }

  return 'internal'
}

/**
 * Le worker de la file : une boucle dans le processus de l'API qui prend les événements un par un, les traite, et réessaie
 * avec un délai croissant jusqu'à un maximum avant de les abandonner. Elle démarre avec l'application et s'arrête
 * proprement à l'arrêt ; en test elle ne démarre pas, les tests appellent `runOnce` ou `drain`.
 */
@Injectable()
export class EventWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(EventWorker.name)
  private timer: NodeJS.Timeout | null = null
  private running: Promise<void> | null = null
  private stopped = false
  private lastPrune = 0

  constructor(
    private readonly events: EventRepo,
    private readonly links: LinkRepo,
    private readonly dispatcher: EventDispatcher,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  onApplicationBootstrap(): void {
    if (this.config.NODE_ENV !== 'test') {
      this.schedule(0)
    }
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    await this.running
  }

  /** Traite au plus un événement prêt ; faux quand il n'y en avait aucun. */
  async runOnce(now: Date = new Date()): Promise<boolean> {
    const event = await this.events.claim(now)
    if (event === null) {
      return false
    }
    try {
      await this.process(event)
      await this.events.markDone(event.id, new Date())
    } catch (error) {
      const code = errorCodeOf(error)
      const dead = code === 'shape' || event.attempts >= MAX_ATTEMPTS
      this.logger.warn(`Event ${event.id} failed (${code}), attempt ${event.attempts}`)
      await this.events.markFailed(
        event.id,
        code,
        dead ? null : new Date(now.getTime() + backoffMs(event.attempts)),
      )
    }

    return true
  }

  /** Traite les événements prêts jusqu'à épuisement (ou `max`) ; rend leur nombre. */
  async drain(max = 1_000, now: Date = new Date()): Promise<number> {
    let count = 0
    while (count < max && (await this.runOnce(now))) {
      count += 1
    }

    return count
  }

  private async process(event: ClaimedEvent): Promise<void> {
    const link = await this.links.find(event.linkId)
    if (link === null || !link.enabled) {
      return
    }
    await this.dispatcher.handlePayload(link, event.kind, event.payload, event.receivedAt)
  }

  private schedule(delay: number): void {
    if (this.stopped) {
      return
    }
    this.timer = setTimeout(() => {
      this.timer = null
      this.running = this.tick().finally(() => {
        this.running = null
        this.schedule(POLL_MS)
      })
    }, delay)
  }

  private async tick(): Promise<void> {
    try {
      const now = new Date()
      await this.events.releaseStale(new Date(now.getTime() - STALE_AFTER_MS))
      await this.drain(100, now)
      if (now.getTime() - this.lastPrune > PRUNE_EVERY_MS) {
        this.lastPrune = now.getTime()
        await this.events.pruneDone(new Date(now.getTime() - KEEP_DONE_MS))
      }
    } catch {
      this.logger.warn('Event worker tick failed')
    }
  }
}
