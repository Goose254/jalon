// -- Imports bibliothèques --
import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common'

// -- Imports internes --
import { MaintenanceRunner } from './maintenance-runner.service.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

const FIRST_TICK_MS = 30_000
const TICK_MS = 60_000

/**
 * Le planificateur : une boucle dans le processus de l'API qui lance les tâches échues. Elle démarre avec l'application et
 * s'arrête proprement à l'arrêt ; en test elle ne démarre pas, les tests appellent `MaintenanceRunner`.
 */
@Injectable()
export class MaintenanceScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MaintenanceScheduler.name)
  private timer: NodeJS.Timeout | null = null
  private running: Promise<void> | null = null
  private stopped = false

  constructor(
    private readonly runner: MaintenanceRunner,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.NODE_ENV === 'test') {
      return
    }
    try {
      await this.runner.register()
    } catch {
      this.logger.warn('Maintenance registration failed')
    }
    this.schedule(FIRST_TICK_MS)
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    await this.running
  }

  private schedule(delay: number): void {
    if (this.stopped) {
      return
    }
    this.timer = setTimeout(() => {
      this.timer = null
      this.running = this.tick().finally(() => {
        this.running = null
        this.schedule(TICK_MS)
      })
    }, delay)
  }

  private async tick(): Promise<void> {
    try {
      await this.runner.runDue()
    } catch {
      this.logger.warn('Maintenance tick failed')
    }
  }
}
