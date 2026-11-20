// -- Imports bibliothèques --
import { randomUUID } from 'node:crypto'

import { Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { MaintenanceRunRepo } from './maintenance-run.repo.js'
import { MaintenanceTasks } from './maintenance-tasks.service.js'
import type { JobResult, MaintenanceJob } from './maintenance.types.js'
import { ValkeyService } from '../valkey/valkey.service.js'

/** Un verrou plus ancien est considéré perdu : le processus qui le tenait s'est arrêté en route. */
const LOCK_TTL_MS = 15 * 60_000
/** Délai avant de réessayer une tâche qui a échoué. */
export const RETRY_AFTER_MS = 5 * 60_000

const lockKey = (job: string): string => `jalon:maintenance:${job}`

const RELEASE_SCRIPT = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0`

/**
 * Exécute les tâches de maintenance : un verrou Valkey par tâche empêche deux processus de la lancer en même temps, le
 * résultat de chaque passage est écrit en base. Ne planifie rien : le planificateur ou la commande l'appelle.
 */
@Injectable()
export class MaintenanceRunner {
  private readonly logger = new Logger(MaintenanceRunner.name)

  constructor(
    private readonly tasks: MaintenanceTasks,
    private readonly runs: MaintenanceRunRepo,
    private readonly valkey: ValkeyService,
  ) {}

  get jobNames(): string[] {
    return this.tasks.jobs.map((job) => job.name)
  }

  /** Crée la ligne de chaque tâche, pour que `jalon doctor` voie aussi celles qui n'ont jamais tourné. */
  async register(): Promise<void> {
    for (const job of this.tasks.jobs) {
      await this.runs.ensure(job.name, Math.round(job.everyMs / 1000))
    }
  }

  /** Lance les tâches échues ; une tâche qui échoue n'empêche pas les suivantes. */
  async runDue(now: Date = new Date()): Promise<JobResult[]> {
    const results: JobResult[] = []
    for (const job of this.tasks.jobs) {
      results.push(await this.runJob(job.name, now, false))
    }

    return results
  }

  /** Lance une tâche ; `force` ignore l'échéance. Une tâche inconnue lève une erreur. */
  async runJob(name: string, now: Date = new Date(), force = true): Promise<JobResult> {
    const job = this.tasks.jobs.find((candidate) => candidate.name === name)
    if (job === undefined) {
      throw new Error(`Tâche de maintenance inconnue : ${name}`)
    }
    if (!force && !(await this.isDue(job, now))) {
      return { name, status: 'not_due' }
    }
    const token = randomUUID()
    const locked = await this.valkey.client.set(lockKey(name), token, 'PX', LOCK_TTL_MS, 'NX')
    if (locked === null) {
      return { name, status: 'locked' }
    }
    try {
      return await this.execute(job, now)
    } finally {
      await this.valkey.client.eval(RELEASE_SCRIPT, 1, lockKey(name), token)
    }
  }

  private async isDue(job: MaintenanceJob, now: Date): Promise<boolean> {
    const row = await this.runs.find(job.name)
    if (row === null || row.lastFinishedAt === null) {
      return true
    }
    const wait = row.lastOk === true ? job.everyMs : RETRY_AFTER_MS

    return now.getTime() - row.lastFinishedAt.getTime() >= wait
  }

  private async execute(job: MaintenanceJob, now: Date): Promise<JobResult> {
    await this.runs.markStarted(job.name, Math.round(job.everyMs / 1000), now)
    try {
      const count = await job.run(now)
      await this.runs.markSucceeded(job.name, new Date(), count)

      return { name: job.name, status: 'ok', count }
    } catch {
      this.logger.warn(`Maintenance job ${job.name} failed (internal)`)
      await this.runs.markFailed(job.name, new Date(), 'internal')

      return { name: job.name, status: 'failed', code: 'internal' }
    }
  }
}
