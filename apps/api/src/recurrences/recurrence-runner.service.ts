// -- Imports bibliothèques --
import type { RecurrenceReason } from '@jalon/shared'
import { HttpException, Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { passOf } from './recurrence-pass.js'
import { PassTakenError, RecurrenceRunRepo } from './recurrence-run.repo.js'
import { RecurrenceTicket } from './recurrence-ticket.service.js'
import { RecurrenceRepo } from './recurrence.repo.js'
import type { RecurrencePass, RecurrenceRecord } from './recurrence.types.js'
import { AuditService } from '../audit/audit.service.js'

/** Récurrences traitées par passage ; les suivantes attendent le prochain tour, une minute plus tard. */
const PER_RUN = 100
/** Un passage s'arrête de lui-même bien avant l'expiration du verrou de la tâche. */
const RUN_BUDGET_MS = 5 * 60 * 1000
/** Une erreur inattendue se retente à chaque tour pendant ce temps, puis l'occurrence est notée en échec. */
const RETRY_MS = 60 * 60 * 1000

/** La tâche qui crée les tickets des récurrences échues, et la purge de leur journal. */
@Injectable()
export class RecurrenceRunner {
  private readonly logger = new Logger(RecurrenceRunner.name)

  constructor(
    private readonly recurrences: RecurrenceRepo,
    private readonly runs: RecurrenceRunRepo,
    private readonly ticket: RecurrenceTicket,
    private readonly audit: AuditService,
  ) {}

  /** Rend le nombre de tickets créés. Une récurrence en erreur n'arrête pas les suivantes. */
  async run(now: Date): Promise<number> {
    const deadline = Date.now() + RUN_BUDGET_MS
    let created = 0
    for (const recurrence of await this.recurrences.due(now, PER_RUN)) {
      if (Date.now() > deadline) {
        break
      }
      if (recurrence.nextRunAt !== null) {
        const pass = passOf(recurrence, recurrence.nextRunAt, now)
        if (await this.process(recurrence, pass)) {
          created += 1
        }
      }
    }

    return created
  }

  /** Purge le journal au-delà des lignes gardées par récurrence. */
  prune(limit: number): Promise<number> {
    return this.runs.prune(limit)
  }

  private async process(recurrence: RecurrenceRecord, pass: RecurrencePass): Promise<boolean> {
    try {
      return await this.attempt(recurrence, pass)
    } catch (error) {
      if (error instanceof PassTakenError) {
        await this.runs.skipKnown(pass)

        return false
      }
      this.logger.error(
        `Récurrence ${recurrence.id} en erreur : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
      )
      if (pass.now.getTime() - pass.occurrence.getTime() > RETRY_MS) {
        await this.fail(recurrence, pass, 'error').catch(() => undefined)
      }

      return false
    }
  }

  private async attempt(recurrence: RecurrenceRecord, pass: RecurrencePass): Promise<boolean> {
    const [problem] = await this.ticket.problems(
      recurrence.projectId,
      recurrence.project.leadId,
      recurrence,
    )
    if (problem !== undefined) {
      await this.fail(recurrence, pass, problem)

      return false
    }
    if (recurrence.waitForPrevious && recurrence.previousOpen) {
      await this.runs.settle(pass, 'skipped', 'previous_open')

      return false
    }
    try {
      await this.ticket.create(recurrence, pass.occurrence, pass.now, this.runs.created(pass))

      return true
    } catch (error) {
      // Un refus de la création ordinaire ne changera pas au tour suivant ; toute autre erreur se retente.
      if (!(error instanceof HttpException) || error.getStatus() >= 500) {
        throw error
      }
      await this.fail(recurrence, pass, 'rejected')

      return false
    }
  }

  private async fail(
    recurrence: RecurrenceRecord,
    pass: RecurrencePass,
    reason: RecurrenceReason,
  ): Promise<void> {
    if (await this.runs.settle(pass, 'failed', reason)) {
      await this.audit.record({
        actorId: null,
        action: 'recurrence.auto_pause',
        targetType: 'ticket_recurrence',
        targetId: recurrence.id,
        data: { projectId: recurrence.projectId, name: recurrence.name, reason },
      })
    }
  }
}
